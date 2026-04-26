'use client'

import { TrendingUp, ArrowRight, RefreshCw, AlertCircle } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useTopPairs } from '@/hooks/useTopPairs'
import type { TimeRange } from '@/lib/dex-types'

function PairSkeleton() {
  return (
    <div className="bg-gray-900/50 border border-gray-800 rounded-lg p-4 animate-pulse">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center space-x-3">
          <div className="h-6 w-8 bg-gray-700 rounded" />
          <div>
            <div className="h-4 w-20 bg-gray-700 rounded mb-1" />
            <div className="h-3 w-16 bg-gray-800 rounded" />
          </div>
        </div>
        <div className="h-4 w-12 bg-gray-700 rounded" />
      </div>
      <div className="space-y-2 mb-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex justify-between">
            <div className="h-3 w-16 bg-gray-800 rounded" />
            <div className="h-3 w-20 bg-gray-700 rounded" />
          </div>
        ))}
      </div>
      <div className="h-8 w-full bg-gray-800 rounded-lg" />
    </div>
  )
}

export default function TopTradingPairs({ range }: { range: TimeRange }) {
  const router = useRouter()
  const { data, loading, error, refetch } = useTopPairs(range, 8)

  if (error && !data) {
    return (
      <div className="gradient-border rounded-xl p-6 h-full flex flex-col">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center space-x-2">
            <TrendingUp className="text-primary-500" size={24} />
            <h2 className="text-2xl font-bold text-white">Top Trading Pairs</h2>
          </div>
          <span className="text-xs text-gray-500">Range: {range}</span>
        </div>

        <div className="flex-1 flex flex-col items-center justify-center text-center space-y-4">
          <AlertCircle className="text-red-500" size={40} />
          <p className="text-gray-400 text-sm max-w-xs">{error}</p>
          <button
            onClick={refetch}
            className="flex items-center space-x-2 bg-primary-900/30 hover:bg-primary-900/50 text-primary-400 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
          >
            <RefreshCw size={14} />
            <span>Retry</span>
          </button>
        </div>
      </div>
    )
  }

  const pairs = data?.pairs ?? []
  const summary = data?.summary

  return (
    <div className="gradient-border rounded-xl p-6 h-full flex flex-col min-h-[840px] max-h-[840px]">
      <div className="flex items-center justify-between mb-6 shrink-0">
        <div className="flex items-center space-x-2">
          <TrendingUp className="text-primary-500" size={24} />
          <h2 className="text-2xl font-bold text-white">Top Trading Pairs</h2>
        </div>

        <div className="flex items-center space-x-2">
          <span className="text-xs text-gray-500">Range: {range}</span>
          <span className="flex items-center space-x-1 text-xs text-green-400 bg-green-900/20 px-2 py-1 rounded-full">
            <span className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse" />
            <span>Live</span>
          </span>
          <button
            onClick={refetch}
            disabled={loading}
            className="text-gray-500 hover:text-primary-400 transition-colors"
            title="Refresh"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3">
        {loading && pairs.length === 0
          ? [0, 1, 2, 3, 4].map((i) => <PairSkeleton key={i} />)
          : pairs.map((pair, idx) => {
              const changePositive = pair.priceChange >= 0
              const pairName = `${pair.token0Symbol}/${pair.token1Symbol}`

              return (
                <div
                  key={pair.pairAddress}
                  className="bg-gray-900/50 border border-gray-800 rounded-lg p-4 hover:border-primary-500 transition-all cursor-pointer hover-lift"
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center space-x-3">
                      <span className="text-xs bg-primary-900/30 text-primary-400 px-2 py-1 rounded font-semibold">
                        #{idx + 1}
                      </span>
                      <div>
                        <h3 className="text-white font-semibold">{pairName}</h3>
                        <p className="text-gray-500 text-xs">{pair.dexName}</p>
                      </div>
                    </div>
                    <span className={`text-sm font-semibold ${changePositive ? 'text-green-500' : 'text-red-500'}`}>
                      {changePositive ? '+' : ''}
                      {pair.priceChange.toFixed(1)}%
                    </span>
                  </div>

                  <div className="space-y-2 mb-3">
                    <div className="flex justify-between">
                      <span className="text-gray-400 text-xs">{range} Volume</span>
                      <span className="text-white text-sm font-semibold">{pair.volume24h}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400 text-xs">Trades</span>
                      <span className="text-white text-sm font-semibold">{pair.tradeCount.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400 text-xs">
                        Price ({token1Label(pair.token1Symbol)}/{token0Label(pair.token0Symbol)})
                      </span>
                      <span className="text-white text-sm font-semibold">{formatPrice(pair.currentPrice)}</span>
                    </div>
                  </div>

                  <button
                    onClick={() => router.push(`/dex/pair?address=${pair.pairAddress}`)}
                    className="w-full bg-gray-800 hover:bg-primary-700 text-white py-2 rounded-lg text-sm font-medium transition-colors flex items-center justify-center space-x-2"
                  >
                    <span>View Pair</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
              )
            })}

        {!loading && pairs.length === 0 && (
          <div className="bg-gray-900/50 border border-gray-800 rounded-lg p-4 text-gray-400 text-sm">
            No trading pairs found for this range.
          </div>
        )}
      </div>

      <div className="mt-4 shrink-0 p-4 bg-gradient-to-br from-primary-900/20 to-primary-900/5 rounded-lg border border-primary-800/30">
        <h4 className="text-white font-semibold mb-2 text-sm">Trading Summary</h4>
        {loading && !summary ? (
          <div className="space-y-1 animate-pulse">
            <div className="flex justify-between">
              <div className="h-3 w-16 bg-gray-800 rounded" />
              <div className="h-3 w-10 bg-gray-700 rounded" />
            </div>
            <div className="flex justify-between">
              <div className="h-3 w-20 bg-gray-800 rounded" />
              <div className="h-3 w-24 bg-gray-700 rounded" />
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            <div className="flex justify-between">
              <span className="text-gray-400 text-xs">Active Pairs</span>
              <span className="text-white text-sm font-semibold">{summary?.totalActivePairs ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400 text-xs">Total Volume ({range})</span>
              <span className="text-white text-sm font-semibold">{summary?.totalVolume ?? '—'}</span>
            </div>
          </div>
        )}
      </div>

      {data?.timestamp && (
        <p className="text-gray-600 text-xs mt-3 text-right shrink-0">
          Updated {new Date(data.timestamp * 1000).toLocaleTimeString()}
        </p>
      )}
    </div>
  )
}

function formatPrice(raw: string): string {
  const n = parseFloat(raw)
  if (!n || isNaN(n)) return '—'
  if (n >= 1_000) return n.toLocaleString(undefined, { maximumFractionDigits: 2 })
  if (n >= 1) return n.toFixed(4)
  if (n >= 0.0001) return n.toFixed(6)
  return n.toExponential(3)
}

function token0Label(sym: string) {
  return sym || 'T0'
}

function token1Label(sym: string) {
  return sym || 'T1'
}