// ─── JWT Auth Library ─────────────────────────────────────────────────────────
//
// Uses `jose` — a lightweight, edge-compatible JWT library that works in
// Next.js API routes AND middleware without any Node.js-specific crypto deps.
//
// Flow:
//   1. User connects wallet → POST /api/auth/login with { walletAddress }
//   2. Server upserts user into Supabase `users` table
//   3. Server signs a JWT containing { address, role } and returns it
//   4. Client stores JWT in localStorage (or cookie)
//   5. Every protected API request sends: Authorization: Bearer <token>
//   6. Middleware / route verifies token and checks role

import { SignJWT, jwtVerify } from 'jose'
import { JWT_SECRET } from './runtime-config'

// ─── JWT secret ───────────────────────────────────────────────────────────────
// Add JWT_SECRET to your .env.local — any random string of 32+ chars
// Example: JWT_SECRET=teamgray-vechain-secret-2026-supersecure

function getSecret(): Uint8Array {
  return new TextEncoder().encode(JWT_SECRET)
}

// ─── Token payload ────────────────────────────────────────────────────────────
export interface JWTPayload {
  address: string   // VeChain wallet address
  role:    string   // 'user' or 'admin'
  iat?:    number   // issued at (added automatically)
  exp?:    number   // expiry (added automatically)
}

// ─── Sign a new JWT ───────────────────────────────────────────────────────────
// Called after successful wallet connection + user upsert
export async function signToken(payload: JWTPayload): Promise<string> {
  const secret = getSecret()
  const token  = await new SignJWT({ address: payload.address, role: payload.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')  // Token valid for 7 days
    .sign(secret)
  return token
}

// ─── Verify and decode a JWT ──────────────────────────────────────────────────
// Returns the decoded payload or null if invalid/expired
export async function verifyToken(token: string): Promise<JWTPayload | null> {
  try {
    const secret = getSecret()
    const { payload } = await jwtVerify(token, secret)
    return {
      address: payload.address as string,
      role:    payload.role    as string,
    }
  } catch {
    return null
  }
}

// ─── Extract token from request headers ──────────────────────────────────────
// Reads Authorization: Bearer <token> header
export function extractToken(request: Request): string | null {
  const authHeader = request.headers.get('Authorization')
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null
  return authHeader.slice(7)
}

// ─── Role checks ──────────────────────────────────────────────────────────────
export function isAdmin(payload: JWTPayload | null): boolean {
  return payload?.role === 'admin'
}
export function isAuthenticated(payload: JWTPayload | null): boolean {
  return !!payload?.address
}
