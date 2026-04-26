'use client'

import { TrendingUp, TrendingDown, DollarSign } from 'lucide-react'
import { useState, useEffect } from 'react'
import { getTransfers, Transfer } from '@/lib/vechain-api'
import { formatVETWithDecimals } from '@/lib/utils'
import { generateMockTransfers } from '@/lib/mock-data'

async function fetchVETPrice(): Promise<number | null> {
  try {
    const res = await fetch('/api/vet-price')
    const data = await res.json()
    return data?.price ?? null
  } catch (error) {
    console.error('Error fetching VET price:', error)
    return null
  }
}

function formatUSD(vet: number, price: number): string {
  const usd = vet * price
  if (usd >= 1_000_000) return `$${(usd / 1_000_000).toFixed(2)}M`
  if (usd >= 1_000) return `$${(usd / 1_000).toFixed(2)}K`
  return `$${usd.toFixed(2)}`
}

export default function VETMovementBox() {
  const [volumeData, setVolumeData] = useState({
    total: '0',
    average: '0',
    peak: '0',
  })
  const [rawVET, setRawVET] = useState({ total: 0, average: 0, peak: 0 })
  const [vetPrice, setVetPrice] = useState<number | null>(null)

  useEffect(() => {
    const fetchVolumeData = async () => {
      try {
        const price = await fetchVETPrice()
        if (price !== null) setVetPrice(price)

        let transfers = await getTransfers({ limit: 100 })

        // Fallback to mock data
        if (transfers.length === 0) {
          console.log('Using mock transfer data')
          transfers = generateMockTransfers(100) as any[]
        }

        let total = BigInt(0)
        let peak = BigInt(0)

        transfers.forEach((transfer: Transfer) => {
          const amount = BigInt(transfer.amount)
          total += amount
          if (amount > peak) peak = amount
        })

        const average = transfers.length > 0 ? total / BigInt(transfers.length) : BigInt(0)

        const totalVET = Number(total) / 1e18
        const avgVET = Number(average) / 1e18
        const peakVET = Number(peak) / 1e18
        setRawVET({ total: totalVET, average: avgVET, peak: peakVET })

        setVolumeData({
          total: formatVETWithDecimals(total.toString()),
          average: formatVETWithDecimals(average.toString()),
          peak: formatVETWithDecimals(peak.toString()),
        })
      } catch (error) {
        console.error('Error fetching volume data:', error)
      }
    }

    fetchVolumeData()
    const interval = setInterval(fetchVolumeData, 4 * 60 * 60 * 1000) // Update every 4 hours
    return () => clearInterval(interval)
  }, [])
  return (
    <div className="gradient-border rounded-xl p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xl font-bold text-white">VET Movement Volume</h3>
        {vetPrice !== null && (
          <span className="flex items-center gap-1 text-xs text-gray-500">
            <DollarSign size={12} />
            1 VET = ${vetPrice.toFixed(4)}
          </span>
        )}
      </div>

      <div className="space-y-4">
        <div className="bg-gray-900/50 rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-gray-400 text-sm">Recent Volume</span>
            <TrendingUp className="text-green-500" size={20} />
          </div>
          <p className="text-2xl font-bold text-white">{volumeData.total} VET</p>
          {vetPrice !== null && (
            <p className="text-yellow-500/80 text-sm mt-1">~{formatUSD(rawVET.total, vetPrice)} USD</p>
          )}
          <p className="text-green-500 text-sm mt-1">Last 100 transfers</p>
        </div>

        <div className="bg-gray-900/50 rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-gray-400 text-sm">Avg Transaction Size</span>
          </div>
          <p className="text-2xl font-bold text-white">{volumeData.average} VET</p>
          {vetPrice !== null && (
            <p className="text-yellow-500/80 text-sm mt-1">~{formatUSD(rawVET.average, vetPrice)} USD</p>
          )}
          <p className="text-gray-500 text-sm mt-1">Per transfer</p>
        </div>

        <div className="bg-gray-900/50 rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-gray-400 text-sm">Peak Transfer</span>
            <TrendingDown className="text-primary-500" size={20} />
          </div>
          <p className="text-2xl font-bold text-white">{volumeData.peak} VET</p>
          {vetPrice !== null && (
            <p className="text-yellow-500/80 text-sm mt-1">~{formatUSD(rawVET.peak, vetPrice)} USD</p>
          )}
          <p className="text-gray-500 text-sm mt-1">Largest recent transfer</p>
        </div>
      </div>
    </div>
  )
}
