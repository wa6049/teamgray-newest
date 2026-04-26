'use client'

import { BarChart3, TrendingUp, Activity, Zap, Loader2 } from 'lucide-react'
import { ActivityZone, ActivityDistribution } from '@/lib/hotspot-service'
import { formatAddress } from '@/lib/utils'

interface HotspotAnalyticsProps {
  zones: ActivityZone[]
  distribution: ActivityDistribution[]
  liveTransactions: number
  txPerMinute: number
  avgZoneSize: number
  loading: boolean
}

export default function HotspotAnalytics({
  zones,
  distribution,
  liveTransactions,
  txPerMinute,
  avgZoneSize,
  loading,
}: HotspotAnalyticsProps) {
  return (
    <div className="gradient-border rounded-xl p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center space-x-2">
          <BarChart3 className="text-primary-500" size={24} />
          <h2 className="text-2xl font-bold text-white">Hotspot Analytics Panel</h2>
        </div>
        {loading && <Loader2 className="text-primary-500 animate-spin" size={18} />}
      </div>

      {/* Real-time Stats */}
      <div className="space-y-3 mb-6">
        <div className="bg-gradient-to-br from-primary-900/20 to-primary-900/5 rounded-lg p-4 border border-primary-800/30">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center space-x-2">
              <Activity className="text-primary-500" size={18} />
              <span className="text-gray-400 text-sm">Live Transactions</span>
            </div>
            <Zap className="text-yellow-500" size={16} />
          </div>
          <p className="text-3xl font-bold text-white">
            {liveTransactions.toLocaleString()}
          </p>
          <p className="text-green-500 text-xs mt-1">
            +{txPerMinute}/min
          </p>
        </div>

        <div className="bg-gray-900/50 rounded-lg p-4">
          <div className="flex items-center space-x-2 mb-2">
            <TrendingUp className="text-primary-500" size={18} />
            <span className="text-gray-400 text-sm">Avg Cluster Size</span>
          </div>
          <p className="text-3xl font-bold text-white">
            {avgZoneSize.toLocaleString()}
          </p>
          <p className="text-gray-500 text-xs mt-1">wallets per cluster</p>
        </div>
      </div>

      {/* Top Zones */}
      <div className="mb-6">
        <h3 className="text-white font-semibold mb-3 text-sm uppercase tracking-wider">
          Top Activity Zones
        </h3>
        <div className="space-y-3">
          {zones.map((zone, idx) => (
            <div
              key={zone.zone}
              className="bg-gray-900/50 border border-gray-800 rounded-lg p-4 hover:border-primary-500 transition-all"
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center space-x-2">
                  <span className="text-xs bg-primary-900/30 text-primary-400 px-2 py-1 rounded font-semibold">
                    #{idx + 1}
                  </span>
                  <span className="text-white font-semibold">{zone.zone}</span>
                </div>
                <span className={`text-sm font-semibold ${zone.growthValue >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                  {zone.growth}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-400 text-xs">{zone.type}</span>
                <span className="text-white font-semibold">{zone.activity} tx</span>
              </div>
              {zone.topAddress && (
                <div className="mt-1">
                  <span className="text-gray-500 text-xs font-mono">
                    {formatAddress(zone.topAddress)}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Activity Distribution */}
      <div className="mb-6">
        <h3 className="text-white font-semibold mb-3 text-sm uppercase tracking-wider">
          Activity Distribution
        </h3>
        <div className="space-y-2">
          {distribution.map((item) => (
            <div key={item.label}>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-gray-400 truncate mr-2">{item.label}</span>
                <span className="text-white font-semibold">{item.percentage}%</span>
              </div>
              <div className="w-full bg-gray-800 rounded-full h-2">
                <div
                  className={`${item.color} h-2 rounded-full transition-all duration-500`}
                  style={{ width: `${item.percentage}%` }}
                ></div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Zone Metrics */}
      <div className="bg-gray-900/50 rounded-lg p-4">
        <h4 className="text-white font-semibold mb-3 text-sm">Zone Metrics</h4>
        <div className="space-y-2">
          <div className="flex justify-between">
            <span className="text-gray-400 text-sm">Active Zones</span>
            <span className="text-white font-semibold">{zones.length}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-400 text-sm">Data Source</span>
            <span className="text-primary-400 font-semibold text-sm">VeChain Mainnet</span>
          </div>
        </div>
      </div>
    </div>
  )
}
