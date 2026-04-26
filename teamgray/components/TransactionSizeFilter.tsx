'use client'

import { Filter } from 'lucide-react'

export type TransactionSizeType = 'all' | 'nano' | 'small' | 'mid' | 'large'
export type TimeRangeType = '24h' | '1w' | '1m' | 'all'

interface TransactionSizeFilterProps {
  selectedSize: TransactionSizeType
  onSizeChange: (size: TransactionSizeType) => void
  timeRange?: TimeRangeType
  onTimeRangeChange?: (range: TimeRangeType) => void
}

export default function TransactionSizeFilter({
  selectedSize,
  onSizeChange,
  timeRange = '24h',
  onTimeRangeChange,
}: TransactionSizeFilterProps) {
  const sizes = [
    { value: 'all' as const, label: 'All Sizes', color: 'bg-gray-700', description: 'Show all transactions' },
    { value: 'nano' as const, label: 'Nano', color: 'bg-blue-500', description: '< $10 USD equivalent' },
    { value: 'small' as const, label: 'Small', color: 'bg-green-500', description: '$10 - $100 USD' },
    { value: 'mid' as const, label: 'Mid', color: 'bg-yellow-500', description: '$100 - $1,000 USD' },
    { value: 'large' as const, label: 'Large', color: 'bg-primary-500', description: '> $1,000 USD' },
  ]

  const timeRanges = [
    { value: '24h' as const, label: '24 hours' },
    { value: '1w' as const, label: '1 week' },
    { value: '1m' as const, label: '1 month' },
    { value: 'all' as const, label: 'All time' },
  ]

  return (
    <div className="gradient-border rounded-xl p-6">
      <div className="flex items-center space-x-2 mb-4">
        <Filter className="text-primary-500" size={20} />
        <h3 className="text-xl font-bold text-white">Transaction Size Filter</h3>
      </div>

      <div className="space-y-4">
        <div>
          <p className="text-gray-400 text-sm mb-3">Filter by Size</p>
          <div className="space-y-2">
            {sizes.map((size) => (
              <button
                key={size.value}
                onClick={() => onSizeChange(size.value)}
                className={`w-full flex items-center space-x-3 p-3 rounded-lg transition-all ${
                  selectedSize === size.value
                    ? 'bg-primary-900/30 border border-primary-500'
                    : 'bg-gray-900/30 border border-gray-800 hover:border-gray-700'
                }`}
              >
                <div className={`w-4 h-4 rounded-full ${size.color}`}></div>
                <div className="flex-1 text-left">
                  <span className="text-white font-medium">{size.label}</span>
                  <span className="text-gray-500 text-xs ml-2">{size.description}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-gray-400 text-sm mb-3">Time Range Filter</p>
          <select
            value={timeRange}
            onChange={(e) => onTimeRangeChange?.(e.target.value as TimeRangeType)}
            className="w-full bg-gray-900 border border-gray-800 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-primary-500 transition-colors"
          >
            {timeRanges.map((range) => (
              <option key={range.value} value={range.value}>
                {range.label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  )
}
