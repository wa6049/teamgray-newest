// GET /api/dex/pair?address=0x...

import { NextRequest, NextResponse } from 'next/server'
import { getPairDetail } from '@/lib/dex-service'
import { getCached, TTL } from '@/lib/cache'

export const maxDuration = 30

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const address = searchParams.get('address')?.toLowerCase()

  if (!address || !/^0x[0-9a-f]{40}$/.test(address)) {
    return NextResponse.json(
      { success: false, message: 'Invalid or missing pair address' },
      { status: 400 },
    )
  }

  try {
    const data = await getCached(
      `dex:pair:${address}`,
      TTL.DEX_PAIR_DETAIL,
      () => getPairDetail(address)
    )
    return NextResponse.json({ success: true, data })
  } catch (error) {
    console.error('[api/dex/pair] error:', error)
    return NextResponse.json(
      { success: false, message: 'Failed to fetch pair detail' },
      { status: 500 },
    )
  }
}
