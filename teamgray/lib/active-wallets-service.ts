export interface ActiveWalletsData {
  totalCount: number
  topWallets: Array<{ address: string; txCount: number }>
  percentageChange: number
  timestamp: number
  transfersAnalyzed: number
}

const CACHE_KEY = 'vechain_active_wallets_db_v3'
const CACHE_DURATION = 15 * 1000 // 15 seconds

function getCachedData(): ActiveWalletsData | null {
  try {
    const cached = localStorage.getItem(CACHE_KEY)
    if (!cached) return null

    const { data, expiresAt } = JSON.parse(cached)

    if (Date.now() > expiresAt) {
      localStorage.removeItem(CACHE_KEY)
      return null
    }

    return data
  } catch (error) {
    console.error('[ActiveWallet] Error reading cache:', error)
    return null
  }
}

function setCachedData(data: ActiveWalletsData): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({
      data,
      expiresAt: Date.now() + CACHE_DURATION,
    }))
  } catch (error) {
    console.error('[ActiveWallet] Error caching data:', error)
  }
}

export async function getActiveWalletsData(): Promise<ActiveWalletsData> {
  const cached = getCachedData()
  if (cached) {
    return cached
  }

  try {
    const response = await fetch('/api/network/active-wallets')
    const result = await response.json()
    
    if (result.success && result.data) {
      setCachedData(result.data)
      return result.data
    }
    
    throw new Error('API route failed to return data')
  } catch (error) {
    console.error('[ActiveWallet] Error fetching from API route:', error)
    // Safe empty fallback
    return {
      totalCount: 0,
      topWallets: [],
      percentageChange: 0,
      timestamp: Date.now(),
      transfersAnalyzed: 0
    }
  }
}

export function clearActiveWalletsCache(): void {
  localStorage.removeItem(CACHE_KEY)
}
