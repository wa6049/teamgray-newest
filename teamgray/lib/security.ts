// ─── Security Utilities ───────────────────────────────────────────────────────
//
// Centralized security functions for input validation, rate limiting,
// and security headers.

import { NextResponse } from 'next/server'

// ─── Input Validation ─────────────────────────────────────────────────────────

/**
 * Validates and sanitizes a numeric limit parameter
 */
export function validateLimit(value: string | null, defaultValue: number = 10, max: number = 100): number {
  if (!value) return defaultValue
  const parsed = parseInt(value, 10)
  if (isNaN(parsed) || parsed < 1) return defaultValue
  return Math.min(parsed, max)
}

/**
 * Validates a time range parameter
 */
export function validateTimeRange(value: string | null): '24h' | '7d' | '30d' {
  if (value === '7d' || value === '30d') return value
  return '24h' // default
}

/**
 * Validates a blockchain address (VeChain format)
 */
export function validateAddress(address: string | null): string | null {
  if (!address) return null
  // VeChain addresses are 42 characters (0x + 40 hex chars)
  const cleaned = address.trim().toLowerCase()
  if (!/^0x[a-f0-9]{40}$/.test(cleaned)) return null
  return cleaned
}

/**
 * Validates a transaction/block hash
 */
export function validateHash(hash: string | null): string | null {
  if (!hash) return null
  // VeChain hashes are 66 characters (0x + 64 hex chars)
  const cleaned = hash.trim().toLowerCase()
  if (!/^0x[a-f0-9]{64}$/.test(cleaned)) return null
  return cleaned
}

/**
 * Sanitize search query to prevent injection
 */
export function sanitizeQuery(query: string | null, maxLength: number = 100): string {
  if (!query) return ''
  return query
    .trim()
    .slice(0, maxLength)
    .replace(/[<>'"]/g, '') // Remove potential XSS characters
}

// ─── Rate Limiting ────────────────────────────────────────────────────────────

interface RateLimitEntry {
  count: number
  resetAt: number
}

const rateLimitStore = new Map<string, RateLimitEntry>()
const RATE_LIMIT_WINDOW_MS = 60_000 // 1 minute
const RATE_LIMIT_MAX_REQUESTS = parseInt(process.env.RATE_LIMIT_PER_MINUTE || '60', 10)

/**
 * Simple in-memory rate limiter
 * For production, use Redis-based rate limiting (e.g., Upstash Rate Limit)
 */
export function checkRateLimit(ip: string): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now()
  const entry = rateLimitStore.get(ip)

  // Clean up expired entries periodically
  if (Math.random() < 0.01) {
    for (const [key, value] of rateLimitStore.entries()) {
      if (value.resetAt < now) rateLimitStore.delete(key)
    }
  }

  if (!entry || entry.resetAt < now) {
    // New window
    const resetAt = now + RATE_LIMIT_WINDOW_MS
    rateLimitStore.set(ip, { count: 1, resetAt })
    return { allowed: true, remaining: RATE_LIMIT_MAX_REQUESTS - 1, resetAt }
  }

  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) {
    return { allowed: false, remaining: 0, resetAt: entry.resetAt }
  }

  entry.count++
  return { allowed: true, remaining: RATE_LIMIT_MAX_REQUESTS - entry.count, resetAt: entry.resetAt }
}

/**
 * Get client IP from request headers
 */
export function getClientIp(request: Request): string {
  // Check common proxy headers
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    return forwarded.split(',')[0].trim()
  }

  const realIp = request.headers.get('x-real-ip')
  if (realIp) return realIp

  // Fallback (won't work behind proxies)
  return 'unknown'
}

// ─── Security Headers ─────────────────────────────────────────────────────────

/**
 * Adds security headers to a NextResponse
 */
export function addSecurityHeaders(response: NextResponse): NextResponse {
  // Content Security Policy
  response.headers.set(
    'Content-Security-Policy',
    "default-src 'self'; " +
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'; " + // Next.js requires unsafe-inline/-eval
    "style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data: https:; " +
    "font-src 'self' data:; " +
    "connect-src 'self' https://mainnet.vechain.org https://testnet.vechain.org wss://mainnet.vechain.org wss://testnet.vechain.org https://*.supabase.co wss://*.supabase.co https://*.upstash.io; " +
    "frame-ancestors 'none';"
  )

  // Prevent clickjacking
  response.headers.set('X-Frame-Options', 'DENY')

  // Prevent MIME type sniffing
  response.headers.set('X-Content-Type-Options', 'nosniff')

  // Enable browser XSS protection
  response.headers.set('X-XSS-Protection', '1; mode=block')

  // Referrer policy
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')

  // Permissions policy
  response.headers.set(
    'Permissions-Policy',
    'geolocation=(), microphone=(), camera=(), payment=()'
  )

  return response
}

/**
 * Creates an error response with security headers and sanitized message
 */
export function secureErrorResponse(
  message: string = 'An error occurred',
  status: number = 500,
  includeDetails: boolean = false,
  details?: any
): NextResponse {
  const response = NextResponse.json(
    {
      success: false,
      message,
      ...(includeDetails && process.env.NODE_ENV === 'development' ? { details } : {})
    },
    { status }
  )

  return addSecurityHeaders(response)
}

/**
 * Creates a success response with security headers
 */
export function secureSuccessResponse<T>(data: T, status: number = 200): NextResponse {
  const response = NextResponse.json(
    {
      success: true,
      data
    },
    { status }
  )

  return addSecurityHeaders(response)
}

// ─── CORS Configuration ───────────────────────────────────────────────────────

const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS?.split(',') || []

/**
 * Validates CORS origin
 */
export function validateCorsOrigin(origin: string | null): boolean {
  if (!origin) return true // Same-origin requests
  if (ALLOWED_ORIGINS.length === 0) return true // No restrictions in development
  return ALLOWED_ORIGINS.includes(origin)
}
