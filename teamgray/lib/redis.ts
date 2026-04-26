import { Redis } from '@upstash/redis'

// ─── Redis client ──────────────────────────────────────────────────────────────
// Falls back gracefully if Upstash env vars are not yet set
// so the app still runs during local dev before Upstash is configured

let redis: Redis | null = null

function getRedis(): Redis | null {
  if (redis) return redis

  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN

  if (!url || !token) {
    // Upstash not configured yet — cache will be skipped, data fetched fresh every time
    return null
  }

  redis = new Redis({ url, token })
  return redis
}

export { getRedis }
