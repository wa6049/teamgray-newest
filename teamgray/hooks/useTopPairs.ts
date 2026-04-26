// ─────────────────────────────────────────────────────────────────────────────
// useTopPairs — React hook for the Top Trading Pairs section
//
// Mirrors the exact same pattern used by useDEXOverview and useDEXComparison:
//   • useState + useEffect + setInterval
//   • Polls every 30 s (pairs & prices change more frequently than overview)
//   • Supports the same TimeRange selector (24h / 7d / 30d)
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect, useCallback } from 'react'
import type { TopPairsResponse, TimeRange } from '@/lib/dex-types'
import { POLLING_INTERVALS } from '@/lib/config'

// Pairs poll every 30 s — prices change faster than overview metrics
const PAIRS_POLL_MS = POLLING_INTERVALS.stats // 30_000 ms

export interface UseTopPairsResult {
  data: TopPairsResponse | null
  loading: boolean
  error: string | null
  refetch: () => void
}

export function useTopPairs(
  range: TimeRange = '24h',
  limit: number = 5,
): UseTopPairsResult {
  const [data,    setData]    = useState<TopPairsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res  = await fetch(`/api/dex/pairs?range=${range}&limit=${limit}`, { cache: 'no-store' })
      const json = await res.json()

      if (!res.ok || !json?.success || !json?.data) {
        throw new Error(json?.message ?? 'Failed to fetch top trading pairs')
      }

      setData(json.data as TopPairsResponse)
    } catch (err) {
      console.error('[useTopPairs] fetch error:', err)
      setError(err instanceof Error ? err.message : 'Unknown error')
    } finally {
      setLoading(false)
    }
  }, [range, limit])

  useEffect(() => {
    fetchData()
    const t = setInterval(fetchData, PAIRS_POLL_MS)
    return () => clearInterval(t)
  }, [fetchData])

  return { data, loading, error, refetch: fetchData }
}
