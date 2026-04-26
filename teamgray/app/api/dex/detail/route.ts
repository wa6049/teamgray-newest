// GET /api/dex/detail?dex=VeSwap&range=24h

import { NextRequest, NextResponse } from 'next/server'
import { getDexDetail } from '@/lib/dex-service'
import { getCached, TTL } from '@/lib/cache'
import type { DexKey, TimeRange } from '@/lib/dex-types'

export const maxDuration = 30

const DEX_KEYS: DexKey[] = ['VeSwap', 'Vexchange (v2)', 'DThor Swap', 'BetterSwap']

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)

  const rawRange = searchParams.get('range') ?? '24h'
  const range: TimeRange = ['24h', '7d', '30d'].includes(rawRange) ? (rawRange as TimeRange) : '24h'

  const rawDex = (searchParams.get('dex') ?? 'VeSwap') as DexKey
  const dex: DexKey = DEX_KEYS.includes(rawDex) ? rawDex : 'VeSwap'

  try {
    const data = await getCached(
      `dex:detail:${dex}:${range}`,
      TTL.DEX_PAIR_DETAIL,
      () => getDexDetail(dex, range)
    )
    return NextResponse.json({ success: true, data })
  } catch (error) {
    console.error('[api/dex/detail] error:', error)
    return NextResponse.json(
      { success: false, message: 'Failed to fetch DEX detail data' },
      { status: 500 }
    )
  }
}
