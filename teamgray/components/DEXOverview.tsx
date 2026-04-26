'use client'

import { Activity, DollarSign, Users, Zap, RefreshCw, AlertCircle } from 'lucide-react'
import { useDEXOverview } from '@/hooks/useDEXOverview'
import type { TimeRange } from '@/lib/dex-types'

function formatVolume(raw: string): string {
  const n = parseFloat(raw)
  if (isNaN(n)) return '0 VET'
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M VET`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K VET`
  return `${n.toFixed(0)} VET`
}

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return n.toLocaleString()
  return String(n)
}

function formatChange(change: number): { label: string; positive: boolean } {
  const positive = change >= 0
  return { label: `${positive ? '+' : ''}${change.toFixed(1)}%`, positive }
}

function SkeletonCard() {
  return (
    <div className="bg-gray-900/50 border border-gray-800 rounded-lg p-5 animate-pulse">
      <div className="flex items-center justify-between mb-3">
        <div className="w-6 h-6 bg-gray-700 rounded" />
        <div className="w-12 h-4 bg-gray-700 rounded" />
      </div>
      <div className="w-28 h-4 bg-gray-700 rounded mb-2" />
      <div className="w-20 h-8 bg-gray-700 rounded" />
    </div>
  )
}

export default function DEXOverview({ range }: { range: TimeRange }) {
  const { data, loading, error, refetch } = useDEXOverview(range)

  const stats = data
    ? [
        { label: `Total DEX Volume (${range})`, value: formatVolume(data.totalVolume), change: formatChange(data.volumeChange), icon: DollarSign },
        { label: 'Active Traders',              value: formatCount(data.activeTraders),     change: formatChange(data.tradersChange), icon: Users },
        { label: 'Total Transactions',          value: formatCount(data.totalTransactions), change: formatChange(data.txChange),      icon: Activity },
        { label: 'Avg Trade Size',              value: formatVolume(data.avgTradeSize),     change: formatChange(data.avgChange),     icon: Zap },
      ]
    : null

  return (
    <div className="gradient-border rounded-xl p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold text-white">DEX Overview</h2>

        <div className="flex items-center space-x-3">
          {data && !loading && (
            <span className="text-xs text-gray-500">
              Updated {new Date(data.timestamp * 1000).toLocaleTimeString()}
            </span>
          )}
          <button
            onClick={refetch}
            disabled={loading}
            className="p-2 rounded-lg bg-gray-900 border border-gray-800 text-gray-400 hover:text-primary-400 hover:border-primary-500 transition-all disabled:opacity-50"
            title="Refresh"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {error && !loading && (
        <div className="flex items-center justify-between bg-red-900/20 border border-red-800/40 rounded-lg p-4 mb-6">
          <div className="flex items-center space-x-3">
            <AlertCircle size={20} className="text-red-400 shrink-0" />
            <p className="text-red-300 text-sm">{error}. Showing last known data or fallback values.</p>
          </div>
          <button onClick={refetch} className="ml-4 px-3 py-1 text-xs bg-red-800/40 hover:bg-red-700/50 text-red-200 rounded-lg transition-colors shrink-0">
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {loading && !data
          ? Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)
          : stats?.map((stat, idx) => {
              const Icon = stat.icon
              return (
                <div
                  key={idx}
                  className="bg-gray-900/50 border border-gray-800 rounded-lg p-5 hover:border-primary-500 transition-all hover-lift"
                >
                  <div className="flex items-center justify-between mb-3">
                    <Icon className="text-primary-500" size={24} />
                    <span className={`text-xs font-semibold ${stat.change.positive ? 'text-green-500' : 'text-red-500'}`}>
                      {stat.change.label}
                    </span>
                  </div>
                  <p className="text-gray-400 text-sm mb-1">{stat.label}</p>
                  <p className="text-2xl font-bold text-white">{stat.value}</p>
                </div>
              )
            })}
      </div>
    </div>
  )
}
