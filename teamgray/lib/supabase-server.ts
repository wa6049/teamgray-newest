import { createClient } from '@supabase/supabase-js'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './runtime-config'

const SERVER_AUTH_OPTIONS = {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
}

export function createPublicSupabaseServerClient() {
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SERVER_AUTH_OPTIONS)
}

export function createUserSupabaseServerClient(accessToken: string) {
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    ...SERVER_AUTH_OPTIONS,
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  })
}

export function extractSupabaseAccessToken(request: Request): string | null {
  return request.headers.get('cookie')?.match(/supabase_access_token=([^;]+)/)?.[1] || null
}
