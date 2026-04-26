// GET /api/dex/pairs?range=24h&limit=5

import { NextRequest } from 'next/server'
import { getTopPairs } from '@/lib/dex-service'
import { getCached, TTL } from '@/lib/cache'
import type { TimeRange } from '@/lib/dex-types'
import { validateLimit, validateTimeRange, secureSuccessResponse, secureErrorResponse } from '@/lib/security'

export const maxDuration = 30

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)

    // Use secure validation functions
    const range = validateTimeRange(searchParams.get('range'))
    const limit = validateLimit(searchParams.get('limit'), 5, 20)

    const data = await getCached(
      `dex:top-pairs:${range}:${limit}`,
      TTL.DEX_TOP_PAIRS,
      () => getTopPairs(range, limit)
    )
    
    return secureSuccessResponse(data)
  } catch (error) {
    if (process.env.NODE_ENV === 'development') {
      console.error('[api/dex/pairs] error:', error)
    }
    return secureErrorResponse(
      'Failed to fetch top trading pairs',
      500,
      process.env.NODE_ENV === 'development',
      error
    )
  }
}
