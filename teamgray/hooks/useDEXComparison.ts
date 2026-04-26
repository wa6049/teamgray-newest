import { useCallback, useEffect, useState } from 'react'
import type { DEXComparisonResponse, TimeRange } from '@/lib/dex-types'
import { POLLING_INTERVALS } from '@/lib/config'

const DEX_POLL_MS = Math.max(POLLING_INTERVALS.stats * 2, 60_000)

export function useDEXComparison(range: TimeRange = '24h') {
  const [data, setData] = useState<DEXComparisonResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/dex/comparison?range=${range}`, { cache: 'no-store' })
      const json = await res.json()

      if (!res.ok || !json?.success || !json?.data) {
        throw new Error(json?.message ?? 'Failed to fetch DEX comparison')
      }

      setData(json.data as DEXComparisonResponse)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error')
    } finally {
      setLoading(false)
    }
  }, [range])

  useEffect(() => {
    fetchData()
    const t = setInterval(fetchData, DEX_POLL_MS)
    return () => clearInterval(t)
  }, [fetchData])

  return { data, loading, error, refetch: fetchData }
}