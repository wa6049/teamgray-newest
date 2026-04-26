// ─────────────────────────────────────────────────────────────────────────────
// useDEXOverview — React hook for the DEX Overview section
//
// Fetches from GET /api/dex/overview?range=<range> and polls every 60 seconds.
// Follows the same state-management pattern already used in app/page.tsx
// (useState + useEffect + setInterval).
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect, useCallback } from 'react'
import type { DEXOverviewResponse, TimeRange } from '@/lib/dex-types'
import { POLLING_INTERVALS } from '@/lib/config'

// Poll DEX overview every 60 s (vs network stats at 30 s — DEX data changes more slowly)
const DEX_POLL_MS = Math.max(POLLING_INTERVALS.stats * 2, 60_000)

export interface UseDEXOverviewResult {
  data: DEXOverviewResponse | null
  loading: boolean
  error: string | null
  /** Call this to manually trigger a refresh */
  refetch: () => void
}

export function useDEXOverview(range: TimeRange = '24h'): UseDEXOverviewResult {
  const [data,    setData]    = useState<DEXOverviewResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch(`/api/dex/overview?range=${range}`, { cache: 'no-store' })
      const result = await response.json()

      if (!response.ok || !result.success || !result.data) {
        throw new Error(result.message ?? 'Failed to fetch DEX overview')
      }

      setData(result.data as DEXOverviewResponse)
    } catch (err) {
      console.error('[useDEXOverview] fetch error:', err)
      setError(err instanceof Error ? err.message : 'Unknown error')
    } finally {
      setLoading(false)
    }
  }, [range])

  // Fetch immediately when range changes, then poll
  useEffect(() => {
    fetchData()
    const interval = setInterval(fetchData, DEX_POLL_MS)
    return () => clearInterval(interval)
  }, [fetchData])

  return { data, loading, error, refetch: fetchData }
}
