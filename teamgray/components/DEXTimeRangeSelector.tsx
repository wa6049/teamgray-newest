'use client'

import type { TimeRange } from '@/lib/dex-types'

const RANGES: Array<{ label: string; value: TimeRange }> = [
  { label: '24h', value: '24h' },
  { label: '7d', value: '7d' },
  { label: '30d', value: '30d' },
]

export default function DEXTimeRangeSelector({
  value,
  onChange,
}: {
  value: TimeRange
  onChange: (v: TimeRange) => void
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-gray-400 hidden sm:block">Time range</span>
      <div className="flex gap-2">
        {RANGES.map((r) => (
          <button
            key={r.value}
            onClick={() => onChange(r.value)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              value === r.value
                ? 'bg-primary-600 text-white'
                : 'bg-gray-800 text-gray-400 hover:text-white hover:bg-gray-700'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>
    </div>
  )
}