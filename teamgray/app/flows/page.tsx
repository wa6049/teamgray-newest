'use client'

import { useState, useEffect, useCallback } from 'react'
import { GitBranch, Filter, RefreshCw } from 'lucide-react'
import NetworkGraph from '@/components/NetworkGraph'
import FlowAnalytics from '@/components/FlowAnalytics'

interface FlowNode {
  address: string
  volume: number
  txCount: number
}

interface FlowEdge {
  from: string
  to: string
  weight: number
}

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

interface FlowData {
  topFlows: TopFlow[]
  topSenders: TopSender[]
  stats: FlowStats
  nodes: FlowNode[]
  edges: FlowEdge[]
}

export default function FlowsPage() {
  const [filterType, setFilterType] = useState<string>('all')
  const [valueFilter, setValueFilter] = useState<string>('all')
  const [bridgeFilter, setBridgeFilter] = useState<string>('all')
  const [cexFilter, setCexFilter] = useState<string>('include')

  const [flowData, setFlowData] = useState<FlowData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchFlowData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ valueFilter })
      const res = await fetch(`/api/flows/stats?${params}`)
      if (!res.ok) throw new Error(`Server error: ${res.status}`)
      const data: FlowData = await res.json()
      setFlowData(data)
    } catch (err) {
      console.error('Failed to load flow data:', err)
      setError('Failed to load flow data. Check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }, [valueFilter])

  // Refetch whenever the value filter changes
  useEffect(() => {
    fetchFlowData()
  }, [fetchFlowData])

  return (
    <div className="container mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center space-x-3 mb-2">
          <GitBranch className="text-primary-500" size={32} />
          <h1 className="text-4xl font-bold text-white">Transaction Flows</h1>
        </div>
        <p className="text-gray-400">Visualize and analyze transaction flows across the network</p>
      </div>

      {/* Filter Controls */}
      <div className="gradient-border rounded-xl p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-2">
            <Filter className="text-primary-500" size={20} />
            <h3 className="text-xl font-bold text-white">Filter Controls</h3>
          </div>
          <button
            onClick={fetchFlowData}
            disabled={loading}
            className="flex items-center space-x-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 rounded-lg text-white text-sm transition-colors"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            <span>{loading ? 'Loading…' : 'Refresh'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* Transaction Type — display filter (no server-side effect yet) */}
          <div>
            <label className="text-gray-400 text-sm mb-2 block">Transaction Type</label>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="w-full bg-gray-900 border border-gray-800 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-primary-500"
            >
              <option value="all">All Types</option>
              <option value="transfer">Transfers</option>
              <option value="contract">Contract Calls</option>
              <option value="dex">DEX Trades</option>
            </select>
          </div>

          {/* Value filter — triggers API refetch */}
          <div>
            <label className="text-gray-400 text-sm mb-2 block">Filter by Value</label>
            <select
              value={valueFilter}
              onChange={(e) => setValueFilter(e.target.value)}
              className="w-full bg-gray-900 border border-gray-800 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-primary-500"
            >
              <option value="all">All Values</option>
              <option value="large">Large (&gt;10K VET)</option>
              <option value="medium">Medium (1K–10K)</option>
              <option value="small">Small (&lt;1K)</option>
            </select>
          </div>

          {/* Bridges */}
          <div>
            <label className="text-gray-400 text-sm mb-2 block">Bridges</label>
            <select
              value={bridgeFilter}
              onChange={(e) => setBridgeFilter(e.target.value)}
              className="w-full bg-gray-900 border border-gray-800 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-primary-500"
            >
              <option value="all">All Bridges</option>
              <option value="ethereum">Ethereum</option>
              <option value="bsc">BSC</option>
              <option value="polygon">Polygon</option>
            </select>
          </div>

          {/* CEX Wallets */}
          <div>
            <label className="text-gray-400 text-sm mb-2 block">CEX Wallets</label>
            <select
              value={cexFilter}
              onChange={(e) => setCexFilter(e.target.value)}
              className="w-full bg-gray-900 border border-gray-800 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-primary-500"
            >
              <option value="include">Show CEX</option>
              <option value="exclude">Hide CEX</option>
              <option value="only">Only CEX</option>
            </select>
          </div>
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="mb-6 p-4 bg-red-900/20 border border-red-800 rounded-lg text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Network Graph — 2 columns */}
        <div className="lg:col-span-2">
          <NetworkGraph
            nodes={flowData?.nodes ?? []}
            edges={flowData?.edges ?? []}
            loading={loading}
          />
        </div>

        {/* Flow Analytics — 1 column */}
        <div>
          <FlowAnalytics
            topFlows={flowData?.topFlows ?? []}
            topSenders={flowData?.topSenders ?? []}
            stats={flowData?.stats ?? null}
            loading={loading}
          />
        </div>
      </div>
    </div>
  )
}
