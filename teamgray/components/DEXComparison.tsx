'use client'

import { BarChart3, ArrowUpRight, RefreshCw } from 'lucide-react'
import { useMemo } from 'react'
import type { DexKey, TimeRange } from '@/lib/dex-types'
import { useDEXComparison } from '@/hooks/useDEXComparison'

function formatCompactInt(n: number): string {
  try {
    return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(n)
  } catch {
    return String(n)
  }
}

export default function DEXComparison({
  range,
  selectedDex,
  onSelectDex,
}: {
  range: TimeRange
  selectedDex: DexKey
  onSelectDex: (dex: DexKey) => void
}) {
  const { data, loading, error, refetch } = useDEXComparison(range)

  const displayName = useMemo(() => {
    const map: Record<string, string> = {
      VeSwap: 'VeChainSwap',
      'Vexchange (v2)': 'VeXchange',
      'DThor Swap': 'ThorSwap',
      BetterSwap: 'BetterSwap',
    }
    return (name: string) => map[name] ?? name
  }, [])

  const rows = useMemo(() => {
    const dexes = data?.dexes ?? []
    return [...dexes].sort((a, b) => (b.volumeRaw ?? 0) - (a.volumeRaw ?? 0))
  }, [data])

  // For 24h we have real on-chain user counts; for 7d/30d the "users" field
  // is just router contract addresses (always 3-4) which is meaningless —
  // so we show "Trades" twice and hide the misleading Users column instead.
  const isLiveRange = range === '24h'

  return (
    <div className="gradient-border rounded-xl p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center space-x-2">
          <BarChart3 className="text-primary-500" size={24} />
          <h2 className="text-2xl font-bold text-white">DEX Comparison Section</h2>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-gray-500 hidden sm:block">Range: {range}</span>
          <button
            onClick={refetch}
            className="inline-flex items-center gap-2 bg-gray-900 border border-gray-800 rounded-lg px-3 py-2 text-white text-sm hover:border-primary-500 transition"
            title="Refresh"
            disabled={loading}
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 bg-red-900/20 border border-red-900/40 rounded-lg p-4 text-red-200 text-sm">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-gray-900/50 border border-gray-800 rounded-lg p-5 animate-pulse">
              <div className="h-5 w-40 bg-gray-800 rounded mb-3" />
              <div className="grid grid-cols-4 gap-4">
                {Array.from({ length: 4 }).map((__, j) => (
                  <div key={j} className="h-8 bg-gray-800 rounded" />
                ))}
              </div>
              <div className="mt-4 h-2 bg-gray-800 rounded" />
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {rows.map((dex, idx) => {
            const change     = dex.change ?? 0
            const changeText = `${change >= 0 ? '+' : ''}${change.toFixed(1)}%`
            const isSelected = dex.name === selectedDex

            return (
              <button
                key={dex.name}
                type="button"
                onClick={() => onSelectDex(dex.name as DexKey)}
                className={[
                  'w-full text-left bg-gray-900/50 border rounded-lg p-5 transition-all hover-lift',
                  isSelected
                    ? 'border-primary-500 ring-1 ring-primary-500/30'
                    : 'border-gray-800 hover:border-primary-500',
                ].join(' ')}
                title="Click to open in DEX Detail View"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-primary-500 to-primary-700 rounded-lg flex items-center justify-center">
                      <span className="text-white font-bold text-lg">#{idx + 1}</span>
                    </div>
                    <div>
                      <h3 className="text-white font-semibold text-lg">
                        {displayName(dex.name)}
                        {isSelected && (
                          <span className="ml-2 text-xs text-primary-300 bg-primary-900/20 px-2 py-0.5 rounded-full">
                            Selected
                          </span>
                        )}
                      </h3>
                      <p className="text-gray-500 text-xs">{dex.marketShare.toFixed(1)}% market share</p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2">
                    <span className={`text-sm font-semibold ${change >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                      {changeText}
                    </span>
                    <ArrowUpRight size={16} className="text-gray-500" />
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-4">
                  <div>
                    <p className="text-gray-400 text-xs mb-1">Volume</p>
                    <p className="text-white font-semibold">{dex.volume}</p>
                  </div>
                  <div>
                    {/* 24h: show real on-chain unique wallet count
                        7d/30d: "users" is just 3-4 router contracts — show Avg Trade instead */}
                    <p className="text-gray-400 text-xs mb-1">{isLiveRange ? 'Users' : 'Avg Trade'}</p>
                    <p className="text-white font-semibold">
                      {isLiveRange
                        ? formatCompactInt(dex.users)
                        : dex.trades > 0
                          ? formatCompactInt(Math.round((dex.volumeRaw ?? 0) / dex.trades))  + ' VET'
                          : '—'
                      }
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-400 text-xs mb-1">Trades</p>
                    <p className="text-white font-semibold">{formatCompactInt(dex.trades)}</p>
                  </div>
                  <div>
                    <p className="text-gray-400 text-xs mb-1">TVL</p>
                    <p className="text-white font-semibold">{dex.tvl}</p>
                  </div>
                </div>

                <div className="mt-4">
                  <div className="w-full bg-gray-800 rounded-full h-2">
                    <div
                      className="bg-gradient-to-r from-primary-600 to-primary-400 h-2 rounded-full transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(0, dex.marketShare))}%` }}
                    />
                  </div>
                </div>
              </button>
            )
          })}

          {rows.length === 0 && (
            <div className="bg-gray-900/50 border border-gray-800 rounded-lg p-5 text-gray-300 text-sm">
              No swap activity found for the selected range.
            </div>
          )}
        </div>
      )}
    </div>
  )
}
