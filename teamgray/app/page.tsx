'use client'

import { Activity, TrendingUp, Users, Zap } from 'lucide-react'
import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import TransactionList from '@/components/TransactionList'
import TransactionSizeFilter, { TimeRangeType, TransactionSizeType } from '@/components/TransactionSizeFilter'
import VETMovementBox from '@/components/VETMovementBox'
import ActiveWallet from '@/components/ActiveWallet'
import { POLLING_INTERVALS } from '@/lib/config'

type NetworkStatsApiResponse = {
  success: boolean
  data?: {
    latestBlock: number
    blockTime: string
    gasUsed: number
    gasLimit: number
    transactions: number
    timestamp: number
    vetVolume24h: string
    activeWallets24h: number
    averageBlockTime: string
  }
  collectorStatus?: {
    isRunning: boolean
    lastProcessedBlock: number
    dbStats: any
  }
  message?: string
}

type BlockStreamPayload = {
  type: 'block'
  data: {
    number: number
    id: string
    timestamp: number
    gasUsed: number
    gasLimit: number
    transactions: number
  }
}

// ─── Skeleton pulse component ─────────────────────────────────────────────────
function StatSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="h-9 w-28 bg-gray-700 rounded-md mb-2" />
      <div className="h-4 w-16 bg-gray-800 rounded-md" />
    </div>
  )
}

export default function Home() {
  const router = useRouter()

  // ── Null means "not yet loaded" — renders skeleton instead of '0' ──────────
  const [stats, setStats] = useState<{
    latestBlockLabel:       string | null
    latestBlockNumber:      number
    activeWallets:          string | null
    activeWalletsChange:    string
    blockTime:              string | null
    volume:                 string | null
    averageBlockTime:       string
    dataCollectorRunning:   boolean
  }>({
    latestBlockLabel:     null,
    latestBlockNumber:    0,
    activeWallets:        null,
    activeWalletsChange:  '+0%',
    blockTime:            null,
    volume:               null,
    averageBlockTime:     '10s',
    dataCollectorRunning: false,
  })

  const [connectionState, setConnectionState] = useState<'connecting' | 'live' | 'disconnected'>('connecting')
  const [latestBlockError, setLatestBlockError] = useState<string | null>(null)
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null)
  const [selectedSize, setSelectedSize] = useState<TransactionSizeType>('all')
  const [timeRange, setTimeRange] = useState<TimeRangeType>('24h')

  // Active wallet data comes in from the ActiveWallet component
  // Only update activeWallets from this source if it hasn't already been set
  // by the network stats API (which is the authoritative source)
  const handleActiveWalletData = useCallback((count: number, percentageChange: number) => {
    const sign = percentageChange >= 0 ? '+' : ''
    setStats((prev) => ({
      ...prev,
      // Only update change percentage from this source — count comes from network stats
      activeWalletsChange: `${sign}${percentageChange.toFixed(1)}%`,
    }))
  }, [])

  // ── Fetch network stats (the authoritative source for all stat cards) ───────
  useEffect(() => {
    const fetchStats = async () => {
      try {
        const response = await fetch('/api/network/stats', { cache: 'no-store' })
        const result = (await response.json()) as NetworkStatsApiResponse

        if (!response.ok || !result.success || !result.data) {
          throw new Error(result.message || 'Failed to fetch network stats')
        }

        const d = result.data
        setStats((prev) => ({
          ...prev,
          latestBlockLabel:     d.latestBlock.toLocaleString(),
          latestBlockNumber:    d.latestBlock,
          averageBlockTime:     `${d.averageBlockTime}s`,
          blockTime:            `${d.blockTime}s`,
          volume:               d.vetVolume24h,
          activeWallets:        d.activeWallets24h.toLocaleString(),
          dataCollectorRunning: result.collectorStatus?.isRunning || false,
        }))
        setLastUpdatedAt(Date.now())
        setLatestBlockError(null)
        setConnectionState('live')
      } catch (error) {
        console.error('Error fetching stats:', error)
        setConnectionState('disconnected')
        setLatestBlockError(error instanceof Error ? error.message : 'Failed to fetch stats')
      }
    }

    fetchStats()
    const interval = setInterval(fetchStats, POLLING_INTERVALS.stats)
    return () => clearInterval(interval)
  }, [])

  // ── Live block stream (only updates block number, not wallet count) ─────────
  useEffect(() => {
    const stream = new EventSource('/api/network/stream')
    setConnectionState('connecting')

    stream.addEventListener('block', (event) => {
      try {
        const parsed = JSON.parse((event as MessageEvent).data) as BlockStreamPayload
        const block = parsed.data
        setStats((prev) => ({
          ...prev,
          latestBlockLabel:  block.number.toLocaleString(),
          latestBlockNumber: block.number,
        }))
        setConnectionState('live')
        setLatestBlockError(null)
        setLastUpdatedAt(Date.now())
      } catch {
        setConnectionState('disconnected')
        setLatestBlockError('Malformed stream payload')
      }
    })

    stream.addEventListener('error', () => {
      setConnectionState('disconnected')
      setLatestBlockError('Live stream disconnected')
    })

    return () => { stream.close() }
  }, [])

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="text-4xl font-bold text-white mb-2">Network Overview</h1>
        <p className="text-gray-400">Real-time VeChain network statistics and transactions</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">

        {/* Latest Block */}
        <div
          className="gradient-border rounded-xl p-6 hover-lift cursor-pointer transition-all"
          onClick={() => stats.latestBlockNumber && router.push(`/blocks/${stats.latestBlockNumber}`)}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-400 text-sm mb-1">Latest Block</p>
              {stats.latestBlockLabel === null
                ? <StatSkeleton />
                : <p className="text-3xl font-bold text-white">{stats.latestBlockLabel}</p>
              }
              <p className="text-primary-500 text-sm mt-2">Click to view -&gt;</p>
              <p className={`text-xs mt-2 ${
                connectionState === 'live' ? 'text-green-500'
                : connectionState === 'connecting' ? 'text-yellow-500'
                : 'text-red-500'
              }`}>
                {connectionState === 'live' ? 'Live' : connectionState === 'connecting' ? 'Connecting...' : 'Disconnected'}
              </p>
              {lastUpdatedAt && (
                <p className="text-xs text-gray-500 mt-1">
                  Updated {Math.max(0, Math.floor((Date.now() - lastUpdatedAt) / 1000))}s ago
                </p>
              )}
              {latestBlockError && <p className="text-xs text-red-500 mt-1">{latestBlockError}</p>}
            </div>
            <Activity className="text-primary-500" size={40} />
          </div>
        </div>

        {/* Active Wallets */}
        <div className="gradient-border rounded-xl p-6 hover-lift">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-400 text-sm mb-1">Active Wallets</p>
              {stats.activeWallets === null
                ? <StatSkeleton />
                : <p className="text-3xl font-bold text-white">{stats.activeWallets}</p>
              }
              {stats.activeWallets !== null && (
                <p className={`text-sm mt-2 ${stats.activeWalletsChange.startsWith('+') ? 'text-green-500' : 'text-red-500'}`}>
                  {stats.activeWalletsChange}
                </p>
              )}
            </div>
            <Users className="text-primary-500" size={40} />
          </div>
        </div>

        {/* Block Time */}
        <div className="gradient-border rounded-xl p-6 hover-lift">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-400 text-sm mb-1">Block Time</p>
              {stats.blockTime === null
                ? <StatSkeleton />
                : <p className="text-3xl font-bold text-white">{stats.blockTime}</p>
              }
              <p className="text-gray-400 text-sm mt-2">Avg block time</p>
            </div>
            <Zap className="text-primary-500" size={40} />
          </div>
        </div>

        {/* VET Volume */}
        <div className="gradient-border rounded-xl p-6 hover-lift">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-400 text-sm mb-1">VET Volume</p>
              {stats.volume === null
                ? <StatSkeleton />
                : <p className="text-3xl font-bold text-white">{stats.volume}</p>
              }
              <p className="text-primary-500 text-sm mt-2">Last 24h</p>
              {stats.dataCollectorRunning && (
                <p className="text-xs text-green-500 mt-1">● Live tracking</p>
              )}
            </div>
            <TrendingUp className="text-primary-500" size={40} />
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <TransactionList sizeFilter={selectedSize} />
        </div>
        <div className="space-y-6">
          <TransactionSizeFilter
            selectedSize={selectedSize}
            onSizeChange={setSelectedSize}
            timeRange={timeRange}
            onTimeRangeChange={setTimeRange}
          />
          <VETMovementBox />
          <ActiveWallet onDataLoad={handleActiveWalletData} />
        </div>
      </div>
    </div>
  )
}
