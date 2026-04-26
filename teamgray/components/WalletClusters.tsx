'use client'

import { Users, TrendingUp, TrendingDown, Loader2 } from 'lucide-react'
import { WalletCluster } from '@/lib/hotspot-service'
import { formatAddress } from '@/lib/utils'

interface WalletClustersProps {
  clusters: WalletCluster[]
  totalClusters: number
  totalWallets: number
  totalVolume: string
  loading: boolean
}

export default function WalletClusters({
  clusters,
  totalClusters,
  totalWallets,
  totalVolume,
  loading,
}: WalletClustersProps) {
  const getActivityColor = (activity: string) => {
    switch (activity) {
      case 'high': return 'bg-primary-500'
      case 'medium': return 'bg-yellow-500'
      case 'low': return 'bg-green-500'
      default: return 'bg-gray-500'
    }
  }

  return (
    <div className="gradient-border rounded-xl p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center space-x-2">
          <Users className="text-primary-500" size={24} />
          <h2 className="text-2xl font-bold text-white">Wallet Clusters</h2>
        </div>
        {loading && <Loader2 className="text-primary-500 animate-spin" size={18} />}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {clusters.map((cluster) => (
          <div
            key={cluster.id}
            className="bg-gray-900/50 border border-gray-800 rounded-lg p-5 hover:border-primary-500 transition-all cursor-pointer hover-lift"
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-white font-semibold text-lg">{cluster.name}</h3>
              <div className={`w-3 h-3 rounded-full ${getActivityColor(cluster.activity)}`}></div>
            </div>

            <div className="space-y-2 mb-3">
              <div className="flex justify-between">
                <span className="text-gray-400 text-sm">Wallets</span>
                <span className="text-white font-semibold">
                  {cluster.wallets.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400 text-sm">Volume</span>
                <span className="text-white font-semibold">{cluster.volume}</span>
              </div>
            </div>

            {cluster.topAddresses.length > 0 && (
              <div className="mb-3">
                <span className="text-gray-500 text-xs">Top address: </span>
                <span className="text-primary-400 text-xs font-mono">
                  {formatAddress(cluster.topAddresses[0])}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-gray-800">
              <span className="text-xs text-gray-500 uppercase">{cluster.activity} activity</span>
              <div className="flex items-center space-x-1">
                {cluster.growthValue >= 0 ? (
                  <TrendingUp className="text-green-500" size={14} />
                ) : (
                  <TrendingDown className="text-red-500" size={14} />
                )}
                <span className={`text-sm font-semibold ${cluster.growthValue >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                  {cluster.growth}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 p-4 bg-gradient-to-br from-primary-900/20 to-primary-900/5 rounded-lg border border-primary-800/30">
        <div className="grid grid-cols-3 gap-4 text-center">
          <div>
            <p className="text-gray-400 text-xs mb-1">Total Clusters</p>
            <p className="text-white text-2xl font-bold">{totalClusters}</p>
          </div>
          <div>
            <p className="text-gray-400 text-xs mb-1">Total Wallets</p>
            <p className="text-white text-2xl font-bold">{totalWallets.toLocaleString()}</p>
          </div>
          <div>
            <p className="text-gray-400 text-xs mb-1">Total Volume</p>
            <p className="text-white text-2xl font-bold">{totalVolume}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
