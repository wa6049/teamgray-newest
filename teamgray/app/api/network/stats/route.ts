import { NextResponse } from 'next/server'
import { getNetworkStats } from '@/lib/vechain-api'
import { db } from '@/lib/database'
import { dataCollector } from '@/lib/data-collector'
import { getCached, TTL } from '@/lib/cache'
import { SUPABASE_URL } from '@/lib/runtime-config'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const data = await getCached('network:stats', TTL.NETWORK_STATS, async () => {
      // Real-time stats from VeChain node
      const stats = await getNetworkStats()

      // Check if Supabase is configured
      const supabaseConfigured = SUPABASE_URL !== 'https://your-project.supabase.co'

      let metrics24h
      if (supabaseConfigured) {
        // Try to get real metrics from database
        try {
          metrics24h = await db.getMetrics24h()
        } catch (dbError) {
          console.warn('[network/stats] Database not available, using demo data')
          // Return demo data if database fails
          metrics24h = {
            totalVolumeVET: 0,
            averageBlockTime: 10,
            totalTransactions: 0,
            uniqueAddresses: new Set(),
            timestamp: Date.now()
          }
        }
      } else {
        // Return demo data when Supabase isn't configured
        console.warn('[network/stats] Supabase not configured, using demo data')
        metrics24h = {
          totalVolumeVET: 0,
          averageBlockTime: 10,
          totalTransactions: 0,
          uniqueAddresses: new Set(),
          timestamp: Date.now()
        }
      }

      let vetVolumeFormatted: string
      if (metrics24h.totalVolumeVET >= 1_000_000) {
        vetVolumeFormatted = `${(metrics24h.totalVolumeVET / 1_000_000).toFixed(2)}M`
      } else if (metrics24h.totalVolumeVET >= 1_000) {
        vetVolumeFormatted = `${(metrics24h.totalVolumeVET / 1_000).toFixed(2)}K`
      } else {
        vetVolumeFormatted = metrics24h.totalVolumeVET.toFixed(2)
      }

      return {
        latestBlock:      stats.latestBlock,
        blockTime:        stats.blockTime,
        gasUsed:          stats.gasUsed,
        gasLimit:         stats.gasLimit,
        transactions:     stats.transactions,
        timestamp:        stats.timestamp,
        vetVolume24h:     vetVolumeFormatted,
        activeWallets24h: metrics24h.uniqueAddresses.size,
        averageBlockTime: metrics24h.averageBlockTime.toFixed(1),
      }
    })

    const collectorStatus = await dataCollector.getStatus()

    return NextResponse.json({
      success: true,
      data,
      collectorStatus,
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    console.error('[network/stats] Error:', error)
    return NextResponse.json({
      success: false,
      error: 'Failed to fetch network stats',
      message: process.env.NODE_ENV === 'development'
        ? (error instanceof Error ? error.message : 'Unknown error')
        : 'An error occurred processing your request',
      timestamp: new Date().toISOString(),
    }, { status: 500 })
  }
}
