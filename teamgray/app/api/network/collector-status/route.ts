import { NextResponse } from 'next/server'
import { dataCollector } from '@/lib/data-collector'
import { db } from '@/lib/database'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const status = await dataCollector.getStatus()
    const metrics24h = await db.getMetrics24h()
    const dbStats = await db.getStats()
    
    return NextResponse.json({
      success: true,
      data: {
        collector: status,
        metrics: {
          totalVolumeVET: metrics24h.totalVolumeVET,
          averageBlockTime: metrics24h.averageBlockTime,
          totalTransactions: metrics24h.totalTransactions,
          uniqueAddresses: metrics24h.uniqueAddresses.size,
          timestamp: metrics24h.timestamp,
        },
        database: dbStats,
      },
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    console.error('[collector-status] error:', error)
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to fetch collector status',
        message: process.env.NODE_ENV === 'development'
          ? (error instanceof Error ? error.message : 'Unknown error')
          : 'An error occurred processing your request',
      },
      { status: 500 }
    )
  }
}
