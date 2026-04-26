// GET /api/transactions/recent?limit=20&format=formatted
//
// Now serves from Supabase (PostgreSQL) instead of hitting VeChain nodes directly.
// Falls back to live VeChain API if DB has no data yet.
// Redis cache with 10s TTL for real-time feel.

import { NextRequest, NextResponse } from 'next/server'
import { getRecentTransactions } from '@/lib/vechain-api'
import { db } from '@/lib/database'
import { getCached, TTL } from '@/lib/cache'
import { formatWalletAddress } from '@/lib/utils'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams
  const limitParam = searchParams.get('limit')
  const format = searchParams.get('format') || 'formatted'
  const limit = limitParam ? Math.min(parseInt(limitParam), 50) : 20

  if (isNaN(limit) || limit < 1) {
    return NextResponse.json(
      { error: 'Invalid limit parameter. Must be between 1 and 50.' },
      { status: 400 }
    )
  }

  try {
    const data = await getCached(
      `transactions:recent:${limit}:${format}`,
      TTL.LIVE_TRANSACTIONS,
      async () => {
        // ── Step 1: Try Supabase first ──────────────────────────────────────
        const dbTxs = await db.getRecentTransactions(limit)

        if (dbTxs.length > 0) {
          return dbTxs.map(tx => ({
            id:               tx.id,
            hash:             tx.id,
            sender:           format === 'formatted' ? formatWalletAddress(tx.from) : tx.from,
            destination:      format === 'formatted' ? formatWalletAddress(tx.to) : tx.to,
            senderFull:       tx.from,
            destinationFull:  tx.to,
            value:            `0x${tx.value.toString(16)}`,
            gas:              tx.gasUsed,
            blockNumber:      tx.blockNumber,
            blockTimestamp:   tx.timestamp,
            source:           'database',
          }))
        }

        // ── Step 2: Fallback to live VeChain API ────────────────────────────
        if (process.env.NODE_ENV === 'development') console.log('[transactions/recent] DB empty, falling back to live API')
        const liveTxs = await getRecentTransactions(limit)

        return liveTxs.map(tx => {
          const clause = tx.clauses[0]
          const sender = tx.origin
          const destination = clause?.to || '0x0000000000000000000000000000000000000000'
          return {
            id:               tx.id,
            hash:             tx.id,
            sender:           format === 'formatted' ? formatWalletAddress(sender) : sender,
            destination:      format === 'formatted' ? formatWalletAddress(destination) : destination,
            senderFull:       sender,
            destinationFull:  destination,
            value:            clause?.value || '0x0',
            gas:              tx.gas,
            blockNumber:      tx.meta.blockNumber,
            blockTimestamp:   tx.meta.blockTimestamp,
            blockID:          tx.meta.blockID,
            clauses:          tx.clauses,
            source:           'live',
          }
        })
      }
    )

    return NextResponse.json({
      success: true,
      count: data.length,
      format,
      data,
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    console.error('[transactions/recent] error:', error)
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to fetch transactions',
        message: process.env.NODE_ENV === 'development'
          ? (error instanceof Error ? error.message : 'Unknown error')
          : 'An error occurred processing your request',
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    )
  }
}
