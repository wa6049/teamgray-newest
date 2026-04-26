'use client'

import { BarChart3, TrendingUp, Activity } from 'lucide-react'
import { formatAddress } from '@/lib/utils'

interface TopFlow {
  from: string
  to: string
  count: number
  volume: string
}

interface TopSender {
  address: string
  count: number
  volume: string
}

interface FlowStats {
  totalFlows: number
  avgFlowSize: string
  uniqueAddresses: number
}

interface FlowAnalyticsProps {
  topFlows: TopFlow[]
  topSenders: TopSender[]
  stats: FlowStats | null
  loading: boolean
}

function SkeletonLine({ width = 'w-full' }: { width?: string }) {
  return <div className={`h-4 bg-gray-800 rounded animate-pulse ${width}`} />
}

export default function FlowAnalytics({
  topFlows,
  topSenders,
  stats,
  loading,
}: FlowAnalyticsProps) {
  // Compute bar widths for the Most Active section based on relative count
  const maxCount = topSenders.length > 0 ? topSenders[0].count : 1

  return (
    <div className="gradient-border rounded-xl p-6">
      <div className="flex items-center space-x-2 mb-6">
        <BarChart3 className="text-primary-500" size={24} />
        <h2 className="text-2xl font-bold text-white">Flow Analytics Panel</h2>
      </div>

      {/* Top Flows */}
      <div className="mb-6">
        <h3 className="text-white font-semibold mb-3 flex items-center space-x-2">
          <TrendingUp size={18} className="text-primary-500" />
          <span>Top Flows</span>
        </h3>
        <div className="space-y-3">
          {loading
            ? Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="bg-gray-900/50 rounded-lg p-4 border border-gray-800 space-y-2">
                  <SkeletonLine width="w-1/3" />
                  <SkeletonLine width="w-full" />
                  <SkeletonLine width="w-1/4" />
                </div>
              ))
            : topFlows.length === 0
            ? (
                <p className="text-gray-500 text-sm text-center py-4">No flow data available</p>
              )
            : topFlows.map((flow, idx) => (
                <div key={idx} className="bg-gray-900/50 rounded-lg p-4 border border-gray-800">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs bg-primary-900/30 text-primary-400 px-2 py-1 rounded">
                      #{idx + 1}
                    </span>
                    <span className="text-white font-semibold">{flow.volume}</span>
                  </div>
                  <div className="flex items-center text-sm mb-1 min-w-0">
                    <span className="text-gray-400 font-mono text-xs truncate">{formatAddress(flow.from, 6, 4)}</span>
                    <span className="text-primary-500 mx-2 flex-shrink-0">→</span>
                    <span className="text-gray-400 font-mono text-xs truncate">{formatAddress(flow.to, 6, 4)}</span>
                  </div>
                  <p className="text-gray-500 text-xs">{flow.count} transaction{flow.count !== 1 ? 's' : ''}</p>
                </div>
              ))}
        </div>
      </div>

      {/* Most Active Addresses */}
      <div className="mb-6">
        <h3 className="text-white font-semibold mb-3 flex items-center space-x-2">
          <Activity size={18} className="text-primary-500" />
          <span>Most Active Addresses</span>
        </h3>
        <div className="space-y-2">
          {loading
            ? Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="bg-gray-900/50 rounded-lg p-3 border border-gray-800 space-y-2">
                  <div className="flex justify-between">
                    <SkeletonLine width="w-1/2" />
                    <SkeletonLine width="w-1/4" />
                  </div>
                  <div className="w-full bg-gray-800 rounded-full h-2 animate-pulse" />
                </div>
              ))
            : topSenders.slice(0, 3).map((sender, idx) => {
                const barWidth = Math.min(100, Math.round((sender.count / maxCount) * 100))
                return (
                  <div key={idx} className="bg-gray-900/50 rounded-lg p-3 border border-gray-800">
                    <div className="flex justify-between items-center">
                      <span className="text-gray-400 text-sm font-mono">
                        {formatAddress(sender.address, 6, 4)}
                      </span>
                      <span className="text-white font-semibold text-sm">{sender.count} tx</span>
                    </div>
                    <div className="mt-2 w-full bg-gray-800 rounded-full h-2">
                      <div
                        className="bg-primary-500 h-2 rounded-full transition-all duration-500"
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                    <p className="text-gray-600 text-xs mt-1">{sender.volume}</p>
                  </div>
                )
              })}
        </div>
      </div>

      {/* Flow Statistics */}
      <div className="bg-gradient-to-br from-primary-900/20 to-primary-900/5 rounded-lg p-4 border border-primary-800/30">
        <h4 className="text-white font-semibold mb-3">Flow Statistics</h4>
        {loading ? (
          <div className="space-y-3">
            <SkeletonLine />
            <SkeletonLine />
            <SkeletonLine />
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex justify-between">
              <span className="text-gray-400 text-sm">Total Flows</span>
              <span className="text-white font-semibold">
                {stats ? stats.totalFlows.toLocaleString() : '—'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400 text-sm">Avg Flow Size</span>
              <span className="text-white font-semibold">
                {stats?.avgFlowSize ?? '—'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400 text-sm">Unique Addresses</span>
              <span className="text-white font-semibold">
                {stats ? stats.uniqueAddresses.toLocaleString() : '—'}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
