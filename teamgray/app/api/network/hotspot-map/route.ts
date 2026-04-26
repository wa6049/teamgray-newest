import { NextRequest, NextResponse } from 'next/server'

import {
  buildHotspotGraph,
  type HotspotGraphTransfer,
  normalizeHotspotTimeframe,
  getHotspotWindowSeconds,
} from '@/lib/hotspot-graph'
import { db } from '@/lib/database'
import { getTransfers } from '@/lib/vechain-api'

export const dynamic = 'force-dynamic'

const TRANSFER_BATCH_SIZE = 500
const TRANSFER_BATCHES = 3
const DEFAULT_LIMIT = 500
const MAX_LIMIT = 1000
const VET_DIVISOR = 1_000_000_000_000n

function safeLimit(value: string | null): number {
  if (!value) return DEFAULT_LIMIT
  const parsed = Number.parseInt(value, 10)
  if (!Number.isFinite(parsed)) return DEFAULT_LIMIT
  return Math.min(MAX_LIMIT, Math.max(100, parsed))
}

function weiBigIntToVET(value: bigint): number {
  return Number(value / VET_DIVISOR) / 1_000_000
}

function weiStringToVET(value: string): number {
  try {
    return weiBigIntToVET(BigInt(value))
  } catch {
    return 0
  }
}

async function getDatabaseTransfers(startTime: number, endTime: number): Promise<HotspotGraphTransfer[]> {
  const transactions = await db.getTransactionsInRange(startTime, endTime)
  return transactions
    .filter(tx => tx.from && tx.to)
    .map((tx) => ({
      from: tx.from,
      to: tx.to,
      value: weiBigIntToVET(tx.value),
      timestamp: tx.timestamp,
    }))
}

async function getFallbackTransfers(startTime: number, endTime: number): Promise<HotspotGraphTransfer[]> {
  const transfers: HotspotGraphTransfer[] = []

  for (let batch = 0; batch < TRANSFER_BATCHES; batch++) {
    const result = await getTransfers({
      offset: batch * TRANSFER_BATCH_SIZE,
      limit: TRANSFER_BATCH_SIZE,
      range: {
        unit: 'time',
        from: startTime,
        to: endTime,
      },
    })

    if (result.length === 0) break

    for (const transfer of result) {
      if (!transfer.sender || !transfer.recipient) continue
      transfers.push({
        from: transfer.sender,
        to: transfer.recipient,
        value: weiStringToVET(transfer.amount),
        timestamp: transfer.meta.blockTimestamp,
      })
    }

    if (result.length < TRANSFER_BATCH_SIZE) break
  }

  return transfers
}

export async function GET(request: NextRequest) {
  try {
    const timeframe = normalizeHotspotTimeframe(request.nextUrl.searchParams.get('window'))
    const limit = safeLimit(request.nextUrl.searchParams.get('limit'))
    const now = Math.floor(Date.now() / 1000)
    const startTime = now - getHotspotWindowSeconds(timeframe)

    let transfers = await getDatabaseTransfers(startTime, now)
    let source: 'database' | 'blockchain-fallback' = 'database'

    if (transfers.length === 0) {
      transfers = await getFallbackTransfers(startTime, now)
      source = 'blockchain-fallback'
    }

    const graph = buildHotspotGraph(transfers, timeframe, {
      limit,
      now: Date.now(),
    })

    return NextResponse.json({
      success: true,
      source,
      graph,
    })
  } catch (error) {
    console.error('[API Hotspot Map] Error:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to build hotspot graph.' },
      { status: 500 }
    )
  }
}
