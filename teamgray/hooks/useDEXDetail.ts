// ─────────────────────────────────────────────────────────────────────────────
// useDEXDetail — React hook for the DEX Detail View section
//
// Fetches from GET /api/dex/detail?dex=<dex>&range=<range> and polls every 60s.
// ─────────────────────────────────────────────────────────────────────────────
'use client'

import { useState, useEffect, useCallback } from 'react'
import type { DexDetailResponse, DexKey, TimeRange } from '@/lib/dex-types'
import { POLLING_INTERVALS } from '@/lib/config'

const DEX_POLL_MS = Math.max(POLLING_INTERVALS.stats * 2, 60_000)

export interface UseDEXDetailResult {
  data: DexDetailResponse | null
  loading: boolean
  error: string | null
  refetch: () => void
}

export function useDEXDetail(dex: DexKey, range: TimeRange = '24h'): UseDEXDetailResult {
  const [data, setData] = useState<DexDetailResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const response = await fetch(`/api/dex/detail?dex=${encodeURIComponent(dex)}&range=${range}`, {
        cache: 'no-store',
      })
      const result = await response.json()

      if (!response.ok || !result.success || !result.data) {
        throw new Error(result.message ?? 'Failed to fetch DEX detail')
      }

      setData(result.data as DexDetailResponse)
    } catch (err) {
      console.error('[useDEXDetail] fetch error:', err)
      setError(err instanceof Error ? err.message : 'Unknown error')
    } finally {
      setLoading(false)
    }
  }, [dex, range])

  useEffect(() => {
    fetchData()
    const interval = setInterval(fetchData, DEX_POLL_MS)
    return () => clearInterval(interval)
  }, [fetchData])

  return { data, loading, error, refetch: fetchData }
}