const DEFAULT_SUPABASE_PROJECT_REF = 'dnzwzqyxbsvgyvfhrcaa'
const DEFAULT_JWT_SECRET = 'teamgray-professor-demo-jwt-secret-2026'

export const DEFAULT_SUPABASE_URL = `https://${DEFAULT_SUPABASE_PROJECT_REF}.supabase.co`
export const DEFAULT_SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_y7mXk2iQv8QhZsuxVRfBqw_b1_dF_QG'

export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL

export const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  DEFAULT_SUPABASE_PUBLISHABLE_KEY

export const SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || null

export const JWT_SECRET = process.env.JWT_SECRET || DEFAULT_JWT_SECRET
export const HAS_SERVICE_ROLE_KEY = Boolean(SUPABASE_SERVICE_ROLE_KEY)
export const USE_DEMO_JWT_SECRET = !process.env.JWT_SECRET
