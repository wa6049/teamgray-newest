'use client'

import { useState, useEffect } from 'react'
import { Database, Activity, TrendingUp, Server } from 'lucide-react'

interface CollectorStatus {
  success: boolean
  data?: {
    collector: {
      isRunning: boolean
      lastProcessedBlock: number
      dbStats: {
        totalBlocks: number
        totalTransactions: number
        blocksLast24h: number
        transactionsLast24h: number
        oldestBlockTime?: number
        latestBlockTime?: number
      }
    }
    metrics: {
      totalVolumeVET: number
      averageBlockTime: number
      totalTransactions: number
      uniqueAddresses: number
      timestamp: number
    }
    database: any
  }
  timestamp: string
}

export default function NetworkStatusPage() {
  const [status, setStatus] = useState<CollectorStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const fetchStatus = async () => {
      try {
        const response = await fetch('/api/network/collector-status')
        const data = await response.json()
        setStatus(data)
        setError(null)
      } catch (err) {
        setError('Failed to fetch collector status')
        console.error(err)
      } finally {
        setLoading(false)
      }
    }

    fetchStatus()
    const interval = setInterval(fetchStatus, 5000) // Update every 5 seconds

    return () => clearInterval(interval)
  }, [])

  const formatTimestamp = (timestamp: number) => {
    return new Date(timestamp * 1000).toLocaleString()
  }

  const formatTimeAgo = (timestamp: number) => {
    const seconds = Math.floor(Date.now() / 1000 - timestamp)
    if (seconds < 60) return `${seconds}s ago`
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
    return `${Math.floor(seconds / 3600)}h ago`
  }

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="text-center py-20">
          <div className="animate-pulse text-gray-400 text-xl">Loading system status...</div>
        </div>
      </div>
    )
  }

  if (error || !status?.success) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="text-center py-20">
          <div className="text-red-500 text-xl">{error || 'Failed to load status'}</div>
        </div>
      </div>
    )
  }

  const { collector, metrics, database } = status.data!
  const db = database ?? collector.dbStats ?? {}
  const isRunning = collector.isRunning || (db.totalBlocks > 0)

  return (
    <div className="container mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-4xl font-bold text-white mb-2">Network Data Collection Status</h1>
        <p className="text-gray-400">Real-time monitoring of the VeChain data collection system</p>
      </div>

      {/* Status Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {/* Collector Status */}
        <div className="gradient-border rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <Server className="text-primary-500" size={24} />
            <div
              className={`px-3 py-1 rounded-full text-xs font-semibold ${
                isRunning ? 'bg-green-900/30 text-green-400' : 'bg-red-900/30 text-red-400'
              }`}
            >
              {isRunning ? '● RUNNING' : '● STOPPED'}
            </div>
          </div>
          <h3 className="text-white font-semibold mb-1">Data Collector</h3>
          <p className="text-2xl font-bold text-primary-500">
            Block #{(collector.lastProcessedBlock ?? 0).toLocaleString()}
          </p>
          <p className="text-gray-400 text-sm mt-1">Last processed</p>
        </div>

        {/* Total Blocks */}
        <div className="gradient-border rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <Database className="text-primary-500" size={24} />
          </div>
          <h3 className="text-white font-semibold mb-1">Blocks Stored</h3>
          <p className="text-2xl font-bold text-white">{(db.totalBlocks ?? 0).toLocaleString()}</p>
          <p className="text-gray-400 text-sm mt-1">
            {(db.blocksLast24h ?? 0).toLocaleString()} in last 24h
          </p>
        </div>

        {/* Total Transactions */}
        <div className="gradient-border rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <Activity className="text-primary-500" size={24} />
          </div>
          <h3 className="text-white font-semibold mb-1">Transactions</h3>
          <p className="text-2xl font-bold text-white">{(db.totalTransactions ?? 0).toLocaleString()}</p>
          <p className="text-gray-400 text-sm mt-1">
            {(db.transactionsLast24h ?? 0).toLocaleString()} in last 24h
          </p>
        </div>

        {/* VET Volume */}
        <div className="gradient-border rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <TrendingUp className="text-primary-500" size={24} />
          </div>
          <h3 className="text-white font-semibold mb-1">VET Volume</h3>
          <p className="text-2xl font-bold text-white">
            {(metrics?.totalVolumeVET ?? 0) >= 1000000
              ? `${((metrics?.totalVolumeVET ?? 0) / 1000000).toFixed(2)}M`
              : (metrics?.totalVolumeVET ?? 0) >= 1000
                ? `${((metrics?.totalVolumeVET ?? 0) / 1000).toFixed(2)}K`
                : (metrics?.totalVolumeVET ?? 0).toFixed(2)}
          </p>
          <p className="text-gray-400 text-sm mt-1">Last 24 hours</p>
        </div>
      </div>

      {/* Detailed Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Network Metrics */}
        <div className="gradient-border rounded-xl p-6">
          <h2 className="text-2xl font-bold text-white mb-6">Network Metrics (24h)</h2>
          <div className="space-y-4">
            <div className="flex justify-between items-center border-b border-gray-800 pb-3">
              <span className="text-gray-400">Average Block Time</span>
              <span className="text-white font-semibold">{(metrics?.averageBlockTime ?? 0).toFixed(2)}s</span>
            </div>
            <div className="flex justify-between items-center border-b border-gray-800 pb-3">
              <span className="text-gray-400">Total Transactions</span>
              <span className="text-white font-semibold">{(metrics?.totalTransactions ?? 0).toLocaleString()}</span>
            </div>
            <div className="flex justify-between items-center border-b border-gray-800 pb-3">
              <span className="text-gray-400">Unique Addresses</span>
              <span className="text-white font-semibold">{(metrics?.uniqueAddresses ?? 0).toLocaleString()}</span>
            </div>
            <div className="flex justify-between items-center border-b border-gray-800 pb-3">
              <span className="text-gray-400">Total VET Volume</span>
              <span className="text-white font-semibold">{(metrics?.totalVolumeVET ?? 0).toLocaleString()} VET</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-400">Last Updated</span>
              <span className="text-white font-semibold">{formatTimeAgo(metrics?.timestamp ?? Date.now() / 1000)}</span>
            </div>
          </div>
        </div>

        {/* Database Info */}
        <div className="gradient-border rounded-xl p-6">
          <h2 className="text-2xl font-bold text-white mb-6">Database Information</h2>
          <div className="space-y-4">
            <div className="flex justify-between items-center border-b border-gray-800 pb-3">
              <span className="text-gray-400">Total Blocks Stored</span>
              <span className="text-white font-semibold">{(db.totalBlocks ?? 0).toLocaleString()}</span>
            </div>
            <div className="flex justify-between items-center border-b border-gray-800 pb-3">
              <span className="text-gray-400">Total Transactions Stored</span>
              <span className="text-white font-semibold">
                {(db.totalTransactions ?? 0).toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between items-center border-b border-gray-800 pb-3">
              <span className="text-gray-400">Oldest Block</span>
              <span className="text-white font-semibold">
                {db.oldestBlockTime
                  ? formatTimestamp(db.oldestBlockTime)
                  : 'N/A'}
              </span>
            </div>
            <div className="flex justify-between items-center border-b border-gray-800 pb-3">
              <span className="text-gray-400">Latest Block</span>
              <span className="text-white font-semibold">
                {db.latestBlockTime ? formatTimestamp(db.latestBlockTime) : 'N/A'}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-400">Collector Status</span>
              <span
                className={`font-semibold ${isRunning ? 'text-green-500' : 'text-red-500'}`}
              >
                {isRunning ? 'Running' : 'Stopped'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Auto-refresh indicator */}
      <div className="mt-6 text-center text-gray-500 text-sm">
        <p>Auto-refreshing every 5 seconds • Last update: {new Date(status.timestamp).toLocaleTimeString()}</p>
      </div>
    </div>
  )
}
