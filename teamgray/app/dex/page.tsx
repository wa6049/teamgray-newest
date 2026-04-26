'use client'

import { useState } from 'react'
import { TrendingUp } from 'lucide-react'
import type { DexKey, TimeRange } from '@/lib/dex-types'

import DEXOverview from '@/components/DEXOverview'
import DEXComparison from '@/components/DEXComparison'
import TopTradingPairs from '@/components/TopTradingPairs'
import DEXDetailView from '@/components/DEXDetailView'
import DEXTimeRangeSelector from '@/components/DEXTimeRangeSelector'

export default function DEXPage() {
  const [timeRange, setTimeRange] = useState<TimeRange>('24h')
  const [selectedDex, setSelectedDex] = useState<DexKey>('VeSwap')

  return (
    <div className="container mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-2">
          <div className="flex items-center space-x-3">
            <TrendingUp className="text-primary-500" size={32} />
            <h1 className="text-4xl font-bold text-white">DEX Analytics</h1>
          </div>

          <DEXTimeRangeSelector value={timeRange} onChange={setTimeRange} />
        </div>

        <p className="text-gray-400">Comprehensive analytics for decentralized exchanges on VeChain</p>
      </div>

      {/* Overview */}
      <div className="mb-6">
        <DEXOverview range={timeRange} />
      </div>

      {/* Comparison + Top pairs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <div className="lg:col-span-2">
          <DEXComparison
            range={timeRange}
            selectedDex={selectedDex}
            onSelectDex={(dex) => {
              setSelectedDex(dex)
              // Optional: jump user down to the detail view
              document.getElementById('dex-detail-view')?.scrollIntoView({ behavior: 'smooth' })
            }}
          />
        </div>

        <div>
          <TopTradingPairs range={timeRange} />
        </div>
      </div>

      {/* Detail view */}
      <div id="dex-detail-view">
        <DEXDetailView
          range={timeRange}
          selectedDex={selectedDex}
          onSelectDex={setSelectedDex}
        />
      </div>
    </div>
  )
}