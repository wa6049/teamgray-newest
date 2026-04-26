import { NextResponse } from 'next/server'
import { verifyToken, isAdmin, extractToken } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/db-admin'
import { HAS_SERVICE_ROLE_KEY } from '@/lib/runtime-config'
import {
  createPublicSupabaseServerClient,
  createUserSupabaseServerClient,
  extractSupabaseAccessToken,
} from '@/lib/supabase-server'

async function getAuthPayload(request: Request) {
  const cookieToken = request.headers.get('cookie')?.match(/auth_token=([^;]+)/)?.[1]
  const token = cookieToken || extractToken(request)
  if (!token) return null
  return verifyToken(token)
}

function getUserScopedClient(request: Request) {
  const accessToken = extractSupabaseAccessToken(request)
  return accessToken ? createUserSupabaseServerClient(accessToken) : null
}

export async function GET(request: Request) {
  const payload = await getAuthPayload(request)
  if (!isAdmin(payload)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const client = HAS_SERVICE_ROLE_KEY ? supabaseAdmin : getUserScopedClient(request)
  if (!client) return NextResponse.json({ error: 'Missing session' }, { status: 401 })

  const { data, error } = await client.from('users').select('*').order('created_at', { ascending: false })
  if (error) {
    console.error('[admin/users GET] error:', error)
    return NextResponse.json({ error: 'Failed to fetch users' }, { status: 500 })
  }
  return NextResponse.json({ users: data })
}

export async function PATCH(request: Request) {
  const payload = await getAuthPayload(request)
  if (!isAdmin(payload)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const client = HAS_SERVICE_ROLE_KEY ? supabaseAdmin : getUserScopedClient(request)
  if (!client) return NextResponse.json({ error: 'Missing session' }, { status: 401 })

  const { id, role } = await request.json()
  const validRoles = ['admin', 'analyst', 'viewer']
  if (!id || !validRoles.includes(role)) return NextResponse.json({ error: 'Invalid params' }, { status: 400 })

  const { error } = await client.from('users').update({ role }).eq('id', id)
  if (error) {
    console.error('[admin/users PATCH] error:', error)
    return NextResponse.json({ error: 'Failed to update user' }, { status: 500 })
  }
  return NextResponse.json({ success: true })
}

export async function POST(request: Request) {
  const payload = await getAuthPayload(request)
  if (!isAdmin(payload)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { email, password, full_name, role, wallet_address } = await request.json()
  if (!email || !password) return NextResponse.json({ error: 'Email and password required' }, { status: 400 })

  if (HAS_SERVICE_ROLE_KEY) {
    const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({ email, password, email_confirm: true })

    if (authError || !authUser?.user) {
      console.error('[admin/users POST] auth error:', authError)
      return NextResponse.json({ error: 'Failed to create user' }, { status: 500 })
    }

    const { error } = await supabaseAdmin.from('users').upsert({
      id: authUser.user.id, email, full_name: full_name || '', role: role || 'viewer',
      wallet_address: wallet_address || null, created_at: new Date().toISOString(),
    }, { onConflict: 'id' })
    if (error) {
      console.error('[admin/users POST] insert error:', error)
      return NextResponse.json({ error: 'Failed to save user profile' }, { status: 500 })
    }
    return NextResponse.json({ success: true })
  }

  const actorClient = getUserScopedClient(request)
  if (!actorClient) return NextResponse.json({ error: 'Missing session' }, { status: 401 })

  const publicClient = createPublicSupabaseServerClient()
  const { data: signUpData, error: signUpError } = await publicClient.auth.signUp({ email, password })
  if (signUpError || !signUpData.user) {
    console.error('[admin/users POST] signup error:', signUpError)
    return NextResponse.json({ error: 'Failed to create auth user' }, { status: 500 })
  }

  const { error } = await actorClient.from('users').upsert({
    id: signUpData.user.id, email, full_name: full_name || '', role: role || 'viewer',
    wallet_address: wallet_address || null, created_at: new Date().toISOString(),
  }, { onConflict: 'id' })
  if (error) {
    console.error('[admin/users POST] insert error:', error)
    return NextResponse.json({ error: 'Failed to save user profile' }, { status: 500 })
  }
  return NextResponse.json({ success: true })
}
