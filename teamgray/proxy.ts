import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { checkRateLimit, getClientIp, addSecurityHeaders } from './lib/security'
import { verifyToken } from './lib/auth'

// Public routes (no auth needed)
const PUBLIC_ROUTES = ['/login', '/api/auth', '/welcome']
// Analyst+ routes (analyst and admin only)
const ANALYST_ROUTES = ['/dex', '/flows', '/hotspots']
// Admin-only routes
const ADMIN_ROUTES = ['/admin', '/api/admin']

export async function proxy(request: NextRequest) {
  const response = NextResponse.next()
  addSecurityHeaders(response)

  const path = request.nextUrl.pathname
  const method = request.method

  // Rate limiting for API routes
  if (path.startsWith('/api/')) {
    const ip = getClientIp(request)
    const { allowed, remaining, resetAt } = checkRateLimit(ip)
    response.headers.set('X-RateLimit-Limit', process.env.RATE_LIMIT_PER_MINUTE || '60')
    response.headers.set('X-RateLimit-Remaining', remaining.toString())
    response.headers.set('X-RateLimit-Reset', new Date(resetAt).toISOString())
    if (!allowed) {
      return new NextResponse(JSON.stringify({ success: false, message: 'Too many requests.' }), {
        status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': Math.ceil((resetAt - Date.now()) / 1000).toString() },
      })
    }

    // CSRF protection: mutation requests must have matching Origin
    if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
      const origin = request.headers.get('origin')
      const host = request.headers.get('host')
      if (origin && host && !origin.includes(host)) {
        return NextResponse.json({ error: 'CSRF rejected' }, { status: 403 })
      }
    }
  }

  // Skip auth check for public routes
  if (PUBLIC_ROUTES.some(r => path.startsWith(r))) return response

  // Extract token from cookie or Authorization header
  const cookieToken = request.cookies.get('auth_token')?.value
  const headerToken = request.headers.get('authorization')?.replace('Bearer ', '')
  const token = cookieToken || headerToken

  // Non-logged-in users: redirect to /welcome with return URL
  if (!token) {
    if (path.startsWith('/api/')) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const url = new URL('/welcome', request.url)
    if (path !== '/') url.searchParams.set('redirect', path)
    return NextResponse.redirect(url)
  }

  const payload = await verifyToken(token)
  if (!payload) {
    if (path.startsWith('/api/')) return NextResponse.json({ error: 'Invalid token' }, { status: 401 })
    // Clear stale cookie on invalid token
    const url = new URL('/welcome', request.url)
    const res = NextResponse.redirect(url)
    res.cookies.delete('auth_token')
    return res
  }

  // Admin route protection
  if (ADMIN_ROUTES.some(r => path.startsWith(r)) && payload.role !== 'admin') {
    if (path.startsWith('/api/')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    return NextResponse.redirect(new URL('/', request.url))
  }

  // Analyst route protection (analyst + admin only)
  if (ANALYST_ROUTES.some(r => path.startsWith(r)) && !['admin', 'analyst'].includes(payload.role)) {
    return NextResponse.redirect(new URL('/', request.url))
  }

  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.png$|.*\\.jpg$|.*\\.svg$).*)'],
}
