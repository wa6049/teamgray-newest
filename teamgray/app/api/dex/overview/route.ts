import { NextRequest, NextResponse } from 'next/server'
import { getDEXOverview } from '@/lib/dex-service'
import { getCached, TTL } from '@/lib/cache'
import type { TimeRange } from '@/lib/dex-types'

export const maxDuration = 30

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const raw = searchParams.get('range') ?? '24h'
  const range: TimeRange = ['24h', '7d', '30d'].includes(raw) ? (raw as TimeRange) : '24h'

  try {
    const data = await getCached(
      `dex:overview:${range}`,
      TTL.DEX_OVERVIEW,
      () => getDEXOverview(range)
    )
    return NextResponse.json({ success: true, data })
  } catch (error) {
    console.error('[api/dex/overview] error:', error)
    return NextResponse.json(
      { success: false, message: 'Failed to fetch DEX overview data' },
      { status: 500 }
    )
  }
}
