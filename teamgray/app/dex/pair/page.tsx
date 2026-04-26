'use client'

import { Suspense } from 'react'
import { useEffect, useState, useCallback } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import {
  ArrowLeft, TrendingUp, TrendingDown, Droplets,
  Activity, RefreshCw, AlertCircle, ExternalLink, Copy, Check
} from 'lucide-react'
import {
  AreaChart, Area, XAxis, YAxis, Tooltip,
  ResponsiveContainer, BarChart, Bar
} from 'recharts'
import type { PairDetailResponse } from '@/lib/dex-service'

// ─── VeChain Stats URLs (these actually work for DEX contracts) ───────────────
const explorerAccount = (addr: string) => `https://vechainstats.com/account/${addr}`
const explorerTx      = (txId: string) => `https://vechainstats.com/transaction/${txId}`

// ─── helpers ──────────────────────────────────────────────────────────────────
function formatPrice(raw: string | number): string {
  const n = typeof raw === 'string' ? parseFloat(raw) : raw
  if (!n || isNaN(n)) return '—'
  if (n >= 1_000) return n.toLocaleString(undefined, { maximumFractionDigits: 2 })
  if (n >= 1) return n.toFixed(4)
  if (n >= 0.0001) return n.toFixed(6)
  return n.toExponential(3)
}

function shortAddr(addr: string) {
  if (!addr || addr.length < 10) return addr
  return addr.slice(0, 6) + '...' + addr.slice(-4)
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500) }}
      className="ml-1 text-gray-500 hover:text-primary-400 transition-colors"
    >
      {copied ? <Check size={13} className="text-green-400" /> : <Copy size={13} />}
    </button>
  )
}

function Skeleton({ className }: { className?: string }) {
  return <div className={`animate-pulse bg-gray-800 rounded ${className ?? ''}`} />
}

// ─── Inner page (uses useSearchParams — must be inside Suspense) ──────────────
function PairDetailInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const address = searchParams.get('address') ?? ''

  const [data, setData] = useState<PairDetailResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    if (!address) return
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ address })
      const res = await fetch(`/api/dex/pair?${params}`, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok || !json?.success) throw new Error(json?.message ?? 'Failed to load pair')
      setData(json.data as PairDetailResponse)
    } catch (e) {
      setError('Failed to load pair data. Please try again.')
    } finally {
      setLoading(false)
    }
  }, [address])

  useEffect(() => {
    loadData()
    const t = setInterval(loadData, 30_000)
    return () => clearInterval(t)
  }, [loadData])

  const pairName = data
    ? `${data.token0.symbol}/${data.token1.symbol}`
    : address ? shortAddr(address) : 'Pair Detail'

  const changePositive = (data?.priceChange ?? 0) >= 0

  if (error && !data) {
    return (
      <div className="container mx-auto px-4 py-8">
        <button onClick={() => router.push('/dex')} className="flex items-center space-x-2 text-gray-400 hover:text-white mb-6 transition-colors">
          <ArrowLeft size={18} /><span>Back to DEX Analytics</span>
        </button>
        <div className="flex flex-col items-center justify-center py-24 space-y-4">
          <AlertCircle className="text-red-500" size={48} />
          <p className="text-gray-400">{error}</p>
          <button onClick={loadData} className="flex items-center space-x-2 bg-primary-900/30 hover:bg-primary-900/50 text-primary-400 px-4 py-2 rounded-lg text-sm transition-colors">
            <RefreshCw size={14} /><span>Retry</span>
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="container mx-auto px-4 py-8">

      {/* Back */}
      <button
        onClick={() => router.push('/dex')}
        className="flex items-center space-x-2 text-gray-400 hover:text-white mb-6 transition-colors group"
      >
        <ArrowLeft size={18} className="group-hover:-translate-x-1 transition-transform" />
        <span>Back to DEX Analytics</span>
      </button>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          {loading && !data
            ? <Skeleton className="h-9 w-48 mb-2" />
            : <h1 className="text-4xl font-bold text-white">{pairName}</h1>
          }
          <div className="flex items-center space-x-3 mt-1">
            {loading && !data
              ? <Skeleton className="h-5 w-32" />
              : (
                <>
                  <span className="text-xs bg-primary-900/30 text-primary-400 px-2 py-1 rounded-full">{data?.dexName}</span>
                  <span className={`text-sm font-semibold ${changePositive ? 'text-green-400' : 'text-red-400'}`}>
                    {changePositive ? '+' : ''}{data?.priceChange.toFixed(1)}% (24h)
                  </span>
                </>
              )
            }
          </div>
        </div>
        <div className="flex items-center space-x-3">
          {data && (
            <a
              href={explorerAccount(data.pairAddress)}
              target="_blank" rel="noopener noreferrer"
              className="flex items-center space-x-1 text-xs text-gray-400 hover:text-primary-400 bg-gray-800 px-3 py-2 rounded-lg transition-colors"
            >
              <ExternalLink size={13} /><span>VeChainStats</span>
            </a>
          )}
          <button onClick={loadData} disabled={loading} className="text-gray-500 hover:text-primary-400 transition-colors" title="Refresh">
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[
          { label: 'Current Price', value: loading && !data ? null : formatPrice(data?.currentPrice ?? '0'), sub: `${data?.token1.symbol ?? ''}/${data?.token0.symbol ?? ''}`, icon: <TrendingUp size={18} className="text-primary-400" /> },
          { label: '24h Volume',    value: loading && !data ? null : data?.volume24h ?? '—',                 sub: 'across all swaps',   icon: <Activity  size={18} className="text-blue-400"    /> },
          { label: 'Trades (24h)', value: loading && !data ? null : (data?.tradeCount ?? 0).toLocaleString(), sub: 'swap events',       icon: <Activity  size={18} className="text-purple-400" /> },
          { label: 'Liquidity',    value: loading && !data ? null : data?.tvlVET ?? '—',                     sub: 'total value locked', icon: <Droplets size={18} className="text-cyan-400"   /> },
        ].map(card => (
          <div key={card.label} className="gradient-border rounded-xl p-4">
            <div className="flex items-center space-x-2 mb-2">{card.icon}<span className="text-gray-400 text-xs">{card.label}</span></div>
            {card.value === null ? <Skeleton className="h-7 w-24 mb-1" /> : <p className="text-white text-xl font-bold">{card.value}</p>}
            <p className="text-gray-600 text-xs mt-1">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* Chart + Token info */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">

        {/* Price chart */}
        <div className="lg:col-span-2 gradient-border rounded-xl p-6">
          <h2 className="text-white font-semibold mb-4 flex items-center space-x-2">
            <TrendingUp size={18} className="text-primary-500" />
            <span>24h Price Chart — {pairName}</span>
          </h2>
          {loading && !data ? <Skeleton className="h-48 w-full" /> : (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={data?.priceChart ?? []}>
                <defs>
                  <linearGradient id="priceGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#DC2626" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#DC2626" stopOpacity={0}   />
                  </linearGradient>
                </defs>
                <XAxis dataKey="hour" tick={{ fill: '#6b7280', fontSize: 10 }} interval={3} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#6b7280', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => formatPrice(v)} width={60} />
                <Tooltip
                  contentStyle={{ background: '#111827', border: '1px solid #374151', borderRadius: 8 }}
                  labelStyle={{ color: '#9ca3af' }} itemStyle={{ color: '#f87171' }}
                  formatter={(v: number) => [formatPrice(v), 'Price']}
                />
                <Area type="monotone" dataKey="price" stroke="#DC2626" strokeWidth={2} fill="url(#priceGrad)" dot={false} connectNulls={false} />
              </AreaChart>
            </ResponsiveContainer>
          )}
          <h3 className="text-gray-400 text-xs mt-4 mb-2">Volume per hour (VET)</h3>
          {loading && !data ? <Skeleton className="h-16 w-full" /> : (
            <ResponsiveContainer width="100%" height={60}>
              <BarChart data={data?.priceChart ?? []}>
                <Bar dataKey="volume" fill="#1d4ed8" radius={[2, 2, 0, 0]} />
                <XAxis dataKey="hour" hide />
                <Tooltip
                  contentStyle={{ background: '#111827', border: '1px solid #374151', borderRadius: 8 }}
                  labelStyle={{ color: '#9ca3af' }} itemStyle={{ color: '#60a5fa' }}
                  formatter={(v: number) => [Math.round(v).toLocaleString() + ' VET', 'Volume']}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Token info + Liquidity */}
        <div className="flex flex-col gap-4">
          {(['token0', 'token1'] as const).map((key, idx) => (
            <div key={key} className="gradient-border rounded-xl p-5">
              <h3 className="text-gray-400 text-xs mb-3 uppercase tracking-wider">Token {idx}</h3>
              {loading && !data
                ? <><Skeleton className="h-5 w-20 mb-2" /><Skeleton className="h-4 w-36" /></>
                : (
                  <>
                    <p className="text-white font-bold text-lg">{data?.[key].symbol}</p>
                    <p className="text-gray-500 text-xs mt-1">Decimals: {data?.[key].decimals}</p>
                    <div className="flex items-center mt-2">
                      <p className="text-gray-500 text-xs font-mono">{shortAddr(data?.[key].address ?? '')}</p>
                      <CopyButton text={data?.[key].address ?? ''} />
                      <a href={explorerAccount(data?.[key].address ?? '')} target="_blank" rel="noopener noreferrer" className="ml-1 text-gray-500 hover:text-primary-400">
                        <ExternalLink size={11} />
                      </a>
                    </div>
                  </>
                )
              }
            </div>
          ))}

          {/* Reserves */}
          <div className="gradient-border rounded-xl p-5">
            <h3 className="text-gray-400 text-xs mb-3 uppercase tracking-wider flex items-center space-x-1">
              <Droplets size={13} /><span>Liquidity Reserves</span>
            </h3>
            {loading && !data
              ? <><Skeleton className="h-4 w-32 mb-2" /><Skeleton className="h-4 w-32" /></>
              : (
                <>
                  {[
                    { sym: data?.token0.symbol, val: data?.reserve0 },
                    { sym: data?.token1.symbol, val: data?.reserve1 },
                  ].map(r => (
                    <div key={r.sym} className="flex justify-between mb-1">
                      <span className="text-gray-400 text-xs">{r.sym}</span>
                      <span className="text-white text-sm font-semibold">
                        {parseFloat(r.val ?? '0').toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  ))}
                  <div className="pt-2 mt-2 border-t border-gray-800 flex justify-between">
                    <span className="text-gray-400 text-xs">TVL</span>
                    <span className="text-primary-400 text-sm font-bold">{data?.tvlVET}</span>
                  </div>
                </>
              )
            }
          </div>
        </div>
      </div>

      {/* Recent Trades */}
      <div className="gradient-border rounded-xl p-6">
        <h2 className="text-white font-semibold mb-4 flex items-center space-x-2">
          <Activity size={18} className="text-primary-500" />
          <span>Recent Trades</span>
          <span className="text-xs text-gray-500">(last 20 swaps, 24h)</span>
        </h2>
        {loading && !data ? (
          <div className="space-y-2">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
        ) : data?.recentTrades.length === 0 ? (
          <p className="text-gray-500 text-sm py-8 text-center">No trades in the last 24 hours</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-gray-500 text-xs border-b border-gray-800">
                  <th className="text-left pb-2">Type</th>
                  <th className="text-right pb-2">Amount In</th>
                  <th className="text-right pb-2">Amount Out</th>
                  <th className="text-right pb-2">Time</th>
                  <th className="text-right pb-2">Tx</th>
                </tr>
              </thead>
              <tbody>
                {data?.recentTrades.map((trade, i) => (
                  <tr key={i} className="border-b border-gray-900 hover:bg-gray-900/40 transition-colors">
                    <td className="py-2.5">
                      <span className={`text-xs font-bold px-2 py-0.5 rounded flex items-center w-fit space-x-1 ${trade.direction === 'BUY' ? 'bg-green-900/40 text-green-400' : 'bg-red-900/40 text-red-400'}`}>
                        {trade.direction === 'BUY' ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                        <span>{trade.direction}</span>
                      </span>
                    </td>
                    <td className="py-2.5 text-right text-gray-300">{trade.amountIn}</td>
                    <td className="py-2.5 text-right text-gray-300">{trade.amountOut}</td>
                    <td className="py-2.5 text-right text-gray-500 text-xs">{trade.timeAgo}</td>
                    <td className="py-2.5 text-right">
                      <a
                        href={explorerTx(trade.txID)}
                        target="_blank" rel="noopener noreferrer"
                        className="text-gray-600 hover:text-primary-400 transition-colors font-mono text-xs"
                      >
                        {shortAddr(trade.txID)}<ExternalLink size={10} className="inline ml-1" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data?.timestamp && (
          <p className="text-gray-700 text-xs mt-4 text-right">
            Updated {new Date(data.timestamp * 1000).toLocaleTimeString()}
          </p>
        )}
      </div>
    </div>
  )
}

// ─── Page export — wraps inner component in Suspense (required for useSearchParams) ──
export default function PairDetailPage() {
  return (
    <Suspense fallback={
      <div className="container mx-auto px-4 py-8">
        <div className="animate-pulse space-y-6">
          <div className="h-6 w-40 bg-gray-800 rounded" />
          <div className="h-10 w-64 bg-gray-800 rounded" />
          <div className="grid grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => <div key={i} className="h-24 bg-gray-800 rounded-xl" />)}
          </div>
          <div className="h-80 bg-gray-800 rounded-xl" />
        </div>
      </div>
    }>
      <PairDetailInner />
    </Suspense>
  )
}
