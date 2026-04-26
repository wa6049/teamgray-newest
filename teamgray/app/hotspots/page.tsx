'use client'

import { useState, useEffect, useCallback } from 'react'
import { MapPin, RefreshCw, Loader2 } from 'lucide-react'
import WalletClusters from '@/components/WalletClusters'
import HotspotMap from '@/components/HotspotMap'
import HotspotAnalytics from '@/components/HotspotAnalytics'
import { fetchHotspotData, clearHotspotCache, HotspotData } from '@/lib/hotspot-service'

export default function HotspotsPage() {
  const [data, setData] = useState<HotspotData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

  const loadData = useCallback(async (forceRefresh = false) => {
    try {
      setLoading(true)
      setError(null)
      if (forceRefresh) clearHotspotCache()
      const hotspotData = await fetchHotspotData()
      setData(hotspotData)
      setLastUpdated(new Date())
    } catch (err) {
      console.error('[HotspotsPage] Error loading data:', err)
      setError('Failed to load hotspot data. Retrying...')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
    // Auto-refresh every 30 seconds
    const interval = setInterval(() => loadData(), 30000)
    return () => clearInterval(interval)
  }, [loadData])

  return (
    <div className="container mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center space-x-3 mb-2">
              <MapPin className="text-primary-500" size={32} />
              <h1 className="text-4xl font-bold text-white">Activity Hotspots</h1>
            </div>
            <p className="text-gray-400">
              Track and analyze high-activity areas in the VeChain network
            </p>
          </div>
          <div className="flex items-center space-x-3">
            {lastUpdated && (
              <span className="text-gray-500 text-xs">
                Updated {lastUpdated.toLocaleTimeString()}
              </span>
            )}
            <button
              onClick={() => loadData(true)}
              disabled={loading}
              className="flex items-center space-x-2 px-4 py-2 bg-gray-900 hover:bg-gray-800 border border-gray-700 rounded-lg transition-colors disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="text-primary-500 animate-spin" size={16} />
              ) : (
                <RefreshCw className="text-primary-500" size={16} />
              )}
              <span className="text-gray-300 text-sm">Refresh</span>
            </button>
          </div>
        </div>
        {error && (
          <div className="mt-3 bg-red-900/20 border border-red-800/30 rounded-lg px-4 py-2">
            <p className="text-red-400 text-sm">{error}</p>
          </div>
        )}
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - Wallet Clusters & Hotspot Map */}
        <div className="lg:col-span-2 space-y-6">
          <WalletClusters
            clusters={data?.clusters ?? []}
            totalClusters={data?.totalClusters ?? 0}
            totalWallets={data?.totalWallets ?? 0}
            totalVolume={data?.totalVolume ?? '--'}
            loading={loading && !data}
          />
          <HotspotMap
            walletActivityMap={data?.walletActivityMap ?? []}
            initialGraph={data?.graph ?? null}
            hotspotCount={data?.hotspotCount ?? 0}
            peakZone={data?.peakZone ?? '--'}
            avgIntensity={data?.avgIntensity ?? 0}
            loading={loading && !data}
          />
        </div>

        {/* Right Column - Analytics Panel */}
        <div>
          <HotspotAnalytics
            zones={data?.zones ?? []}
            distribution={data?.distribution ?? []}
            liveTransactions={data?.liveTransactions ?? 0}
            txPerMinute={data?.txPerMinute ?? 0}
            avgZoneSize={data?.avgZoneSize ?? 0}
            loading={loading && !data}
          />
        </div>
      </div>
    </div>
  )
}
