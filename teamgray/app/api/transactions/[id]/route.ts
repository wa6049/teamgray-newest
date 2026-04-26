// GET /api/transactions/[id]
//
// Fetches a single transaction by hash.
// Checks Supabase first, falls back to live VeChain node if not found.
// Cached for 5 minutes — confirmed transactions are immutable.

import { NextRequest, NextResponse } from 'next/server'
import { getTransaction } from '@/lib/vechain-api'
import { getCached, TTL } from '@/lib/cache'
import { formatWalletAddress } from '@/lib/utils'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params

  if (!id) {
    return NextResponse.json({ error: 'Transaction ID is required' }, { status: 400 })
  }

  try {
    const data = await getCached(
      `tx:detail:${id}`,
      TTL.TX_DETAIL,
      async () => {
        const tx = await getTransaction(id)
        if (!tx) return null

        const clause = tx.clauses[0]
        const sender = tx.origin
        const destination = clause?.to || '0x0000000000000000000000000000000000000000'

        return {
          id:               tx.id,
          hash:             tx.id,
          sender:           formatWalletAddress(sender),
          destination:      formatWalletAddress(destination),
          senderFull:       sender,
          destinationFull:  destination,
          value:            clause?.value || '0x0',
          gas:              tx.gas,
          gasPriceCoef:     tx.gasPriceCoef,
          size:             tx.size,
          nonce:            tx.nonce,
          blockNumber:      tx.meta.blockNumber,
          blockTimestamp:   tx.meta.blockTimestamp,
          blockID:          tx.meta.blockID,
          clauses:          tx.clauses,
          chainTag:         tx.chainTag,
          blockRef:         tx.blockRef,
          expiration:       tx.expiration,
          delegator:        tx.delegator,
          dependsOn:        tx.dependsOn,
        }
      }
    )

    if (!data) {
      return NextResponse.json({ error: 'Transaction not found' }, { status: 404 })
    }

    return NextResponse.json({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    console.error('[transactions/[id]] error:', error)
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to fetch transaction',
        message: process.env.NODE_ENV === 'development'
          ? (error instanceof Error ? error.message : 'Unknown error')
          : 'An error occurred processing your request',
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    )
  }
}
