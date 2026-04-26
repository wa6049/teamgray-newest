'use client'

import { useEffect, useMemo, useState } from 'react'
import { LineChart as LineChartIcon, Info, ExternalLink, RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'

import type { DexKey, TimeRange } from '@/lib/dex-types'
import { useDEXDetail } from '@/hooks/useDEXDetail'

const DEX_OPTIONS: Array<{ label: string; value: DexKey }> = [
  { label: 'VeChainSwap (VeSwap)', value: 'VeSwap' },
  { label: 'VeXchange (v2)', value: 'Vexchange (v2)' },
  { label: 'ThorSwap (DThor Swap)', value: 'DThor Swap' },
  { label: 'BetterSwap', value: 'BetterSwap' },
]

const TRADES_PER_PAGE = 5

function compactAddress(addr: string): string {
  const a = addr?.toLowerCase() ?? ''
  if (a.length < 10) return a
  return `${a.slice(0, 6)}…${a.slice(-4)}`
}

function formatCompact(n: number): string {
  if (!isFinite(n)) return '0'
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1) + 'B'
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M'
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K'
  return Math.round(n).toString()
}

export default function DEXDetailView({
  range,
  selectedDex,
  onSelectDex,
}: {
  range: TimeRange
  selectedDex: DexKey
  onSelectDex: (dex: DexKey) => void
}) {
  const { data, loading, error, refetch } = useDEXDetail(selectedDex, range)
  const [tradePage, setTradePage] = useState(1)

  useEffect(() => {
    setTradePage(1)
  }, [selectedDex, range])

  const chartData = useMemo(() => {
    const series = data?.volumeSeries ?? []
    return series.map((p) => ({ label: p.label, volume: p.volume }))
  }, [data])

  const allTrades = data?.recentTrades ?? []
  const totalTradePages = Math.max(1, Math.ceil(allTrades.length / TRADES_PER_PAGE))
  const paginatedTrades = allTrades.slice(
    (tradePage - 1) * TRADES_PER_PAGE,
    tradePage * TRADES_PER_PAGE
  )

  useEffect(() => {
    if (tradePage > totalTradePages) {
      setTradePage(totalTradePages)
    }
  }, [tradePage, totalTradePages])

  return (
    <div className="gradient-border rounded-xl p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-6">
        <div className="flex items-center space-x-2">
          <LineChartIcon className="text-primary-500" size={24} />
          <h2 className="text-2xl font-bold text-white">DEX Detail View (per DEX)</h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-gray-500">Range: {range}</span>

          <select
            value={selectedDex}
            onChange={(e) => onSelectDex(e.target.value as DexKey)}
            className="bg-gray-900 border border-gray-800 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-primary-500"
          >
            {DEX_OPTIONS.map((dex) => (
              <option key={dex.value} value={dex.value}>
                {dex.label}
              </option>
            ))}
          </select>

          <button
            onClick={refetch}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-gray-900 hover:bg-gray-800 border border-gray-800 text-white transition-colors"
            title="Refresh"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            <span className="text-sm">Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-6 rounded-lg border border-red-800/40 bg-red-900/10 px-4 py-3 text-red-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Info */}
        <div className="lg:col-span-2 space-y-6">
          {/* DEX Header */}
          <div className="bg-gradient-to-br from-primary-900/20 to-primary-900/5 rounded-lg p-6 border border-primary-800/30">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-4">
                <div className="w-16 h-16 bg-gradient-to-br from-primary-500 to-primary-700 rounded-xl flex items-center justify-center">
                  <span className="text-white font-bold text-2xl">
                    {(data?.dex?.name ?? selectedDex).charAt(0)}
                  </span>
                </div>
                <div>
                  <h3 className="text-white font-bold text-2xl">{data?.dex?.name ?? selectedDex}</h3>
                  <p className="text-gray-400">On-chain Swap analytics</p>
                </div>
              </div>

              {data?.dex?.websiteUrl ? (
                <a
                  href={data.dex.websiteUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2 bg-gray-900 hover:bg-gray-800 rounded-lg transition-colors"
                  title="Open DEX"
                >
                  <ExternalLink className="text-primary-500" size={20} />
                </a>
              ) : (
                <div className="p-2 bg-gray-900 rounded-lg opacity-60">
                  <ExternalLink className="text-primary-500" size={20} />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <p className="text-gray-400 text-sm mb-1">{range} Volume</p>
                <p className="text-white text-xl font-bold">
                  {loading && !data ? '…' : data?.metrics.volume ?? '0 VET'}
                </p>
                <p className={`text-xs mt-1 ${(data?.metrics.volumeChange ?? 0) >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                  {data ? `${data.metrics.volumeChange >= 0 ? '+' : ''}${data.metrics.volumeChange}% vs prev` : ''}
                </p>
              </div>

              <div>
                <p className="text-gray-400 text-sm mb-1">Total Value Locked</p>
                <p className="text-white text-xl font-bold">
                  {loading && !data ? '…' : data?.metrics.tvl ?? '0 VET'}
                </p>
              </div>

              <div>
                <p className="text-gray-400 text-sm mb-1">Market Share</p>
                <p className="text-white text-xl font-bold">
                  {loading && !data ? '…' : `${(data?.metrics.marketShare ?? 0).toFixed(1)}%`}
                </p>
              </div>
            </div>
          </div>

          {/* Volume Chart */}
          <div className="bg-gray-900/50 border border-gray-800 rounded-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-white font-semibold">Volume Chart ({range})</h3>
              <div className="text-xs text-gray-500">Approx. VET volume per bucket</div>
            </div>

            <div className="h-64 bg-black rounded-lg border border-gray-800">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 12, right: 16, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                  <XAxis dataKey="label" tick={{ fill: '#9CA3AF', fontSize: 12 }} interval="preserveStartEnd" />
                  <YAxis
                    tick={{ fill: '#9CA3AF', fontSize: 12 }}
                    tickFormatter={(v) => formatCompact(Number(v))}
                    width={50}
                  />
                  <Tooltip
                    contentStyle={{
                      background: '#0B0B0B',
                      border: '1px solid #27272A',
                      borderRadius: 8,
                    }}
                    labelStyle={{ color: '#E5E7EB' }}
                    formatter={(value: any) => [`${Math.round(Number(value)).toLocaleString()} VET`, 'Volume']}
                  />
                  <Line type="monotone" dataKey="volume" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Recent Trades */}
          <div className="bg-gray-900/50 border border-gray-800 rounded-lg p-6 min-h-[360px] flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-white font-semibold">Recent Trades</h3>
              <span className="text-xs text-gray-500">
                {allTrades.length} total
              </span>
            </div>

            {!data && loading ? (
              <div className="text-gray-400">Loading…</div>
            ) : (
              <>
                <div className="flex-1 space-y-2">
                  {paginatedTrades.map((t) => (
                    <div
                      key={`${t.txID}-${t.blockTimestamp}`}
                      className="flex items-center justify-between py-3 border-b border-gray-800 last:border-0"
                    >
                      <div className="flex items-center space-x-3">
                        <span className="text-primary-400 font-mono text-sm">{t.pairSymbol}</span>
                        <span className={`text-xs font-semibold ${t.direction === 'BUY' ? 'text-green-500' : 'text-red-500'}`}>
                          {t.direction}
                        </span>
                      </div>

                      <div className="text-right">
                        <p className="text-white font-semibold text-sm">{t.amountIn}</p>
                        <p className="text-gray-500 text-xs">{t.timeAgo}</p>
                      </div>
                    </div>
                  ))}

                  {paginatedTrades.length === 0 && (
                    <div className="text-gray-400">No trades found in the selected range.</div>
                  )}
                </div>

                <div className="mt-4 pt-4 border-t border-gray-800 flex items-center justify-between">
                  <span className="text-xs text-gray-500">
                    Page {totalTradePages === 0 ? 0 : tradePage} of {totalTradePages}
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setTradePage((p) => Math.max(1, p - 1))}
                      disabled={tradePage === 1}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-700 transition-colors"
                    >
                      <ChevronLeft size={14} />
                      Prev
                    </button>

                    <button
                      onClick={() => setTradePage((p) => Math.min(totalTradePages, p + 1))}
                      disabled={tradePage === totalTradePages || totalTradePages === 0}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-700 transition-colors"
                    >
                      Next
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Side Panel */}
        <div className="space-y-6">
          {/* DEX Info */}
          <div className="bg-gray-900/50 border border-gray-800 rounded-lg p-5">
            <div className="flex items-center space-x-2 mb-4">
              <Info className="text-primary-500" size={18} />
              <h4 className="text-white font-semibold">DEX Information</h4>
            </div>

            <div className="space-y-3">
              <div>
                <p className="text-gray-400 text-xs mb-1">Router</p>
                <p className="text-white text-sm font-semibold">
                  {data?.dex?.routerAddress ? compactAddress(data.dex.routerAddress) : '—'}
                </p>
              </div>
              <div>
                <p className="text-gray-400 text-xs mb-1">Factory</p>
                <p className="text-white text-sm font-semibold">
                  {data?.dex?.factoryAddress ? compactAddress(data.dex.factoryAddress) : '—'}
                </p>
              </div>
              <div>
                <p className="text-gray-400 text-xs mb-1">Discovered Pairs</p>
                <p className="text-white text-sm font-semibold">{data?.dex?.discoveredPairs ?? '—'}</p>
              </div>
              <div>
                <p className="text-gray-400 text-xs mb-1">{range} Trades</p>
                <p className="text-white text-sm font-semibold">{data?.metrics.trades ?? '—'}</p>
                {data && (
                  <p className={`text-xs mt-1 ${data.metrics.tradesChange >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                    {data.metrics.tradesChange >= 0 ? '+' : ''}
                    {data.metrics.tradesChange}% vs prev
                  </p>
                )}
              </div>
              <div>
                <p className="text-gray-400 text-xs mb-1">{range} Active Traders</p>
                <p className="text-white text-sm font-semibold">{data?.metrics.activeTraders ?? '—'}</p>
              </div>
            </div>
          </div>

          {/* Top Pairs on this DEX */}
          <div className="bg-gray-900/50 border border-gray-800 rounded-lg p-5">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-white font-semibold">Top Pairs</h4>
              <span className="text-xs text-gray-500">by {range} volume</span>
            </div>

            <div className="space-y-3">
              {(data?.topPairs ?? []).slice(0, 5).map((p, idx) => (
                <div key={p.pairAddress} className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <span className="text-xs text-primary-400">#{idx + 1}</span>
                    <a
                      href={p.dexUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-white text-sm font-medium hover:text-primary-300 transition-colors"
                      title={p.pairAddress}
                    >
                      {p.pairSymbol}
                    </a>
                  </div>
                  <div className="text-right">
                    <div className="text-white text-xs font-semibold">{p.volume}</div>
                    <div className={`text-xs ${p.change >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                      {p.change >= 0 ? '+' : ''}
                      {p.change.toFixed(1)}%
                    </div>
                  </div>
                </div>
              ))}

              {(data?.topPairs?.length ?? 0) === 0 && <div className="text-gray-400">No pair activity found.</div>}
            </div>
          </div>

          {/* Note */}
          <div className="bg-gray-900/50 border border-gray-800 rounded-lg p-5">
            <h4 className="text-white font-semibold mb-2">Fees</h4>
            <p className="text-gray-400 text-sm">
              Fee settings are defined in each DEX’s smart contracts. This dashboard focuses on on-chain swaps, volume,
              users, TVL and market share.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}