import { createClient } from '@supabase/supabase-js'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './runtime-config'

const supabaseUrl = SUPABASE_URL
const supabaseAnonKey = SUPABASE_PUBLISHABLE_KEY

const isConfigured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
)

if (!isConfigured) {
  console.warn(
    '⚠️  Supabase env vars not configured - using bundled read-only defaults.\n' +
    '   Set .env.local to enable private auth/admin features.'
  )
}

/**
 * Client-side Supabase client
 * 
 * ⚠️  SECURITY: This client uses the ANON KEY which is exposed in the browser.
 * All database tables MUST have Row Level Security (RLS) enabled.
 * 
 * For admin operations, use supabaseAdmin from './db-admin' instead.
 */
export const supabase = createClient(
  supabaseUrl,
  supabaseAnonKey
)

// ─── Typed helpers for each table ─────────────────────────────────────────────

export type DbBlock = {
  block_number: number
  block_id: string
  timestamp: string
  transactions_count: number
  gas_used: number
  gas_limit: number
  total_score: number
  signer: string
  created_at?: string
}

export type DbTransaction = {
  tx_hash: string
  block_number: number
  from_address: string
  to_address: string
  value: string
  vtho_used: string
  timestamp: string
  tx_type: string
  status: string
  clauses?: object
  created_at?: string
}

export type DbWallet = {
  address: string
  balance_vet: string
  balance_vtho: string
  first_seen: string
  last_active: string
  tx_count: number
  wallet_type: string
  updated_at?: string
}

export type DbDexSwap = {
  id?: number
  tx_hash: string
  pair_address: string
  dex_name: string
  token_in: string
  token_out: string
  token_in_symbol: string
  token_out_symbol: string
  amount_in: string
  amount_out: string
  amount_in_usd?: number
  trader_address: string
  block_number: number
  timestamp: string
  created_at?: string
}

export type DbTradingPair = {
  pair_address: string
  dex_name: string
  token0_address: string
  token1_address: string
  token0_symbol: string
  token1_symbol: string
  volume_24h: string
  volume_7d: string
  trade_count_24h: number
  last_price?: string
  last_trade_at?: string
  updated_at?: string
}

export type DbUser = {
  wallet_address: string
  role: string
  created_at?: string
  last_login?: string
}
