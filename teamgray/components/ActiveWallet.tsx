'use client'

import { Wallet, ArrowUpRight, Clock } from 'lucide-react'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { getActiveWalletsData } from '@/lib/active-wallets-service'
import { formatAddress } from '@/lib/utils'

interface ActiveWalletProps {
  onDataLoad?: (count: number, change: number) => void
}

export default function ActiveWallet({ onDataLoad }: ActiveWalletProps) {
  const router = useRouter()
  const [topWallets, setTopWallets] = useState<Array<{ address: string; txCount: number }>>([])
  const [loading, setLoading] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

  useEffect(() => {
    const fetchActiveWallets = async () => {
      try {
        setLoading(true)
        const data = await getActiveWalletsData()

        setTopWallets(data.topWallets)
        setTotalCount(data.totalCount)
        setLastUpdated(new Date(data.timestamp))
        setLoading(false)

        if (onDataLoad) {
          onDataLoad(data.totalCount, data.percentageChange)
        }
      } catch (error) {
        console.error('[ActiveWallet] Error:', error)
        setLoading(false)
      }
    }

    fetchActiveWallets()

    const interval = setInterval(fetchActiveWallets, 60 * 60 * 1000)
    return () => clearInterval(interval)
  }, [onDataLoad])

  const handleWalletClick = (address: string) => {
    router.push(`/search?address=${address}`)
  }

  const getTimeSinceUpdate = () => {
    if (!lastUpdated) return ''
    const mins = Math.floor((Date.now() - lastUpdated.getTime()) / 60000)
    if (mins === 0) return 'Just now'
    if (mins === 1) return '1 min ago'
    if (mins < 60) return `${mins} mins ago`
    return '1 hour ago'
  }

  return (
    <div className="gradient-border rounded-xl p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-2">
          <Wallet className="text-primary-500" size={20} />
          <h3 className="text-xl font-bold text-white">Active Wallets</h3>
        </div>
        {lastUpdated && (
          <div className="flex items-center space-x-1 text-xs text-gray-500">
            <Clock size={12} />
            <span>{getTimeSinceUpdate()}</span>
          </div>
        )}
      </div>

      {loading ? (
        <div className="text-center py-8">
          <div className="animate-pulse text-gray-400">Loading wallets...</div>
        </div>
      ) : (
        <div className="space-y-3">
          {topWallets.map((wallet, idx) => (
            <div
              key={wallet.address}
              onClick={() => handleWalletClick(wallet.address)}
              className="bg-gray-900/50 border border-gray-800 rounded-lg p-4 hover:border-primary-500 hover:bg-gray-900/70 transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-primary-400 font-mono text-sm group-hover:text-primary-300 transition-colors">
                  {formatAddress(wallet.address)}
                </span>
                <span className="text-xs bg-primary-900/30 text-primary-400 px-2 py-1 rounded">
                  #{idx + 1}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-white font-semibold">{wallet.txCount} transactions</p>
                  <p className="text-gray-500 text-xs">Last hour</p>
                </div>
                <ArrowUpRight className="text-gray-500 group-hover:text-primary-500 transition-colors" size={16} />
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 pt-4 border-t border-gray-800">
        <div className="flex justify-between text-sm">
          <span className="text-gray-400">Total Active (Last Hour)</span>
          <span className="text-white font-semibold">{totalCount.toLocaleString()} wallets</span>
        </div>
      </div>
    </div>
  )
}
