import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const res = await fetch(
      'https://api.coingecko.com/api/v3/simple/price?ids=vechain&vs_currencies=usd',
      {
        headers: {
          'Accept': 'application/json',
        },
        next: { revalidate: 300 } // Cache for 5 minutes
      }
    )

    if (!res.ok) {
      throw new Error(`CoinGecko API returned ${res.status}`)
    }

    const data = await res.json()
    const price = data?.vechain?.usd ?? null

    return NextResponse.json({ price })
  } catch (error) {
    console.error('Error fetching VET price from CoinGecko:', error)
    return NextResponse.json(
      { price: null, error: 'Failed to fetch VET price' },
      { status: 500 }
    )
  }
}
