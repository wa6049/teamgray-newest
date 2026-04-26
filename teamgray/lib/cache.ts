import { getRedis } from './redis'

/**
 * getCached<T>
 *
 * Universal cache-first helper used by every API route.
 *
 * Flow:
 *   1. Check Redis for a fresh cached result
 *   2. If found → return instantly (< 50ms)
 *   3. If not found → run fetchFn() to get fresh data
 *   4. Store result in Redis with TTL
 *   5. Return fresh data
 *
 * If Redis is not configured, fetchFn() runs every time (no cache).
 */
export async function getCached<T>(
  key: string,
  ttlSeconds: number,
  fetchFn: () => Promise<T>
): Promise<T> {
  const redis = getRedis()

  if (redis) {
    try {
      const cached = await redis.get<T>(key)
      if (cached !== null && cached !== undefined) {
        return cached
      }
    } catch (err) {
      console.warn(`[cache] Redis GET failed for key "${key}":`, err)
    }
  }

  const data = await fetchFn()

  if (redis && data !== null && data !== undefined) {
    try {
      await redis.setex(key, ttlSeconds, JSON.stringify(data))
    } catch (err) {
      console.warn(`[cache] Redis SET failed for key "${key}":`, err)
    }
  }

  return data
}

export async function invalidateCache(key: string): Promise<void> {
  const redis = getRedis()
  if (!redis) return
  try {
    await redis.del(key)
  } catch (err) {
    console.warn(`[cache] Redis DEL failed for key "${key}":`, err)
  }
}

// ─── TTL constants (seconds) ──────────────────────────────────────────────────
// Increased DEX TTLs to reduce Vercel CPU usage on free tier
// DEX data changes slowly — 5 min cache is safe and saves significant compute

export const TTL = {
  LIVE_TRANSACTIONS:  10,    // Latest tx feed — needs to feel real-time
  NETWORK_STATS:      60,    // Network dashboard (was 30s — bumped to save CPU)
  DEX_TOP_PAIRS:     300,    // Top trading pairs (was 60s — 5 min is fine)
  DEX_OVERVIEW:      300,    // DEX analytics overview (was 60s — 5 min)
  DEX_COMPARISON:    300,    // DEX comparison table (was 60s — 5 min)
  DEX_PAIR_DETAIL:   300,    // Individual pair detail page (was 120s)
  DEX_PAIR_CHART:    300,    // Price chart data (was 120s)
  WALLET_PROFILE:    120,    // Wallet balance + history
  SEARCH_RESULT:     120,    // Search results per query (was 60s)
  BLOCK_DETAIL:      600,    // Block data — immutable, safe to cache longer
  TX_DETAIL:         600,    // Transaction data — immutable
  SESSION:          3600,    // Auth session tokens
} as const
