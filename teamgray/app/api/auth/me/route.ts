import { NextResponse } from 'next/server'
import { verifyToken, extractToken, signToken } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/db-admin'
import { JWT_SECRET } from '@/lib/runtime-config'
import { createUserSupabaseServerClient, extractSupabaseAccessToken } from '@/lib/supabase-server'
import { jwtVerify } from 'jose'

export async function GET(request: Request) {
  const token = request.headers.get('cookie')?.match(/auth_token=([^;]+)/)?.[1]
    || extractToken(request)
  if (!token) return NextResponse.json({ user: null }, { status: 401 })

  const payload = await verifyToken(token)
  if (!payload) return NextResponse.json({ user: null }, { status: 401 })

  const accessToken = extractSupabaseAccessToken(request)
  const client = accessToken ? createUserSupabaseServerClient(accessToken) : supabaseAdmin
  const { data } = await client.from('users').select('*').eq('id', payload.address).maybeSingle()
  const user = data ? { ...data, role: data.role } : { role: payload.role }

  const res = NextResponse.json({ user })

  // Auto-refresh token if expiring within 1 day
  try {
    const secret = new TextEncoder().encode(JWT_SECRET)
    const { payload: raw } = await jwtVerify(token, secret)
    const exp = (raw.exp || 0) * 1000
    const oneDayMs = 24 * 60 * 60 * 1000
    if (exp - Date.now() < oneDayMs) {
      const newToken = await signToken({ address: payload.address, role: data?.role || payload.role })
      res.cookies.set('auth_token', newToken, {
        httpOnly: true, secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax', maxAge: 604800, path: '/',
      })
      res.headers.set('X-Token-Refreshed', 'true')
    }
  } catch {}

  return res
}
