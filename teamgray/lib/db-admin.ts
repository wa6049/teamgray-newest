// ─── Server-Side Supabase Client ──────────────────────────────────────────────
//
// This file creates a Supabase client using the SERVICE ROLE KEY
// which has full database access bypassing Row Level Security (RLS).
//
// ⚠️  NEVER import this in client-side code!
// ⚠️  Only use in:
//     - API routes (app/api/**/route.ts)
//     - Server Components
//     - Server Actions
//     - Background jobs

import { createClient } from '@supabase/supabase-js'
import {
  HAS_SERVICE_ROLE_KEY,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_SERVICE_ROLE_KEY,
  SUPABASE_URL,
} from './runtime-config'

if (!HAS_SERVICE_ROLE_KEY) {
  console.warn(
    '[db-admin] SUPABASE_SERVICE_ROLE_KEY is not set. Falling back to the publishable key for RLS-scoped server reads.'
  )
}

const supabaseUrl = SUPABASE_URL
const supabaseKey = SUPABASE_SERVICE_ROLE_KEY || SUPABASE_PUBLISHABLE_KEY

if (!supabaseUrl || !supabaseKey) {
  throw new Error('Missing Supabase configuration. Check your environment variables.')
}

/**
 * Server-side Supabase client with admin privileges
 * Use this for backend operations that need to bypass RLS
 */
export const supabaseAdmin = createClient(supabaseUrl, supabaseKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
})

// Export the same types as db.ts for compatibility
export type {
  DbBlock,
  DbTransaction,
  DbWallet,
  DbDexSwap,
  DbTradingPair,
} from './db'
