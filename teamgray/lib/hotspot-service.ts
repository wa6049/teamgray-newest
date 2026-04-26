import { getTransfers, getLatestBlock, getAccount } from './vechain-api'
import {
  createEmptyHotspotGraph,
  type HotspotGraphData,
  type HotspotTimeframe,
} from './hotspot-graph'

// --- Types ---

export interface WalletCluster {
  id: number
  name: string
  wallets: number
  volume: string
  volumeRaw: number
  activity: 'high' | 'medium' | 'low'
  growth: string
  growthValue: number
  topAddresses: string[]
}

export interface ActivityZone {
  zone: string
  activity: number
  growth: string
  growthValue: number
  type: string
  topAddress: string
}

export interface ActivityDistribution {
  label: string
  percentage: number
  color: string
}

export interface HotspotData {
  clusters: WalletCluster[]
  zones: ActivityZone[]
  distribution: ActivityDistribution[]
  liveTransactions: number
  txPerMinute: number
  totalClusters: number
  totalWallets: number
  totalVolume: string
  avgZoneSize: number
  peakZone: string
  avgIntensity: number
  hotspotCount: number
  walletActivityMap: Array<{ address: string; txCount: number; totalVolume: number }>
  graph: HotspotGraphData
  timestamp: number
}

interface CachedHotspotData {
  data: HotspotData
  expiresAt: number
}

const CACHE_KEY = 'vechain_hotspot_cache'
const CACHE_DURATION = 30 * 1000
// Fetch transfers in batches to avoid 403 from public node rate limits
const TRANSFERS_BATCH_SIZE = 500
const TRANSFERS_BATCHES = 3 // 3 batches × 500 = 1500 total per period
// VeChain: ~1 block every 10s → ~360 blocks/hour
const BLOCKS_PER_PERIOD = 360
// How many top wallets to check hasCode on (to separate contracts from wallets)
const CONTRACT_CHECK_LIMIT = 25

// --- Core fetch ---

export async function fetchHotspotData(): Promise<HotspotData> {
  const cached = getCachedData()
  if (cached) return cached

  try {
    const [data, graph] = await Promise.all([
      fetchFromBlockchain(),
      fetchHotspotGraph('1h'),
    ])
    data.graph = graph
    setCachedData(data)
    return data
  } catch (error) {
    console.error('[HotspotService] Error fetching hotspot data:', error)
    const fallback = getFallbackData()
    try {
      fallback.graph = await fetchHotspotGraph('1h')
    } catch {
      // Keep the empty graph fallback when the route is unavailable.
    }
    return fallback
  }
}

async function fetchHotspotGraph(timeframe: HotspotTimeframe): Promise<HotspotGraphData> {
  try {
    const response = await fetch(`/api/network/hotspot-map?window=${timeframe}`, {
      cache: 'no-store',
    })
    if (!response.ok) {
      throw new Error(`Hotspot graph request failed with ${response.status}`)
    }

    const result = await response.json()
    if (!result?.success || !result.graph) {
      throw new Error('Hotspot graph API did not return graph data')
    }

    return result.graph as HotspotGraphData
  } catch (error) {
    console.error('[HotspotService] Error fetching hotspot graph:', error)
    return createEmptyHotspotGraph(timeframe)
  }
}

// --- Analysis helpers ---

interface WalletStats {
  txCount: number
  totalVolume: number
  isContract?: boolean
}

function analyzeTransfers(transfers: Array<{ sender: string; recipient: string; amount: string }>): Map<string, WalletStats> {
  const stats = new Map<string, WalletStats>()

  transfers.forEach(transfer => {
    const amount = Number(BigInt(transfer.amount || '0')) / 1e18

    if (transfer.sender) {
      const existing = stats.get(transfer.sender) || { txCount: 0, totalVolume: 0 }
      existing.txCount++
      existing.totalVolume += amount
      stats.set(transfer.sender, existing)
    }

    if (transfer.recipient) {
      const existing = stats.get(transfer.recipient) || { txCount: 0, totalVolume: 0 }
      existing.txCount++
      existing.totalVolume += amount
      stats.set(transfer.recipient, existing)
    }
  })

  return stats
}

/**
 * Check top N wallets via getAccount() to see if they're smart contracts (hasCode: true).
 * This lets us distinguish contracts from regular wallets for cluster naming.
 */
async function enrichWithContractInfo(
  stats: Map<string, WalletStats>,
  sortedAddresses: string[]
): Promise<void> {
  const toCheck = sortedAddresses.slice(0, CONTRACT_CHECK_LIMIT)

  const results = await Promise.allSettled(
    toCheck.map(addr => getAccount(addr))
  )

  results.forEach((result, idx) => {
    const addr = toCheck[idx]
    const walletStats = stats.get(addr)
    if (walletStats && result.status === 'fulfilled') {
      walletStats.isContract = result.value.hasCode
    }
  })
}

/**
 * Compare volume in current period vs previous period for a set of addresses.
 * Uses total volume of the SAME tier in the previous period for fair comparison.
 */
function computeVolumeGrowth(
  currentEntries: Array<[string, WalletStats]>,
  previousStats: Map<string, WalletStats>,
  previousTierVolume: number
): { growth: string; growthValue: number } {
  const currentVol = currentEntries.reduce((sum, [, s]) => sum + s.totalVolume, 0)

  if (previousTierVolume <= 0) {
    return currentVol > 0
      ? { growth: 'New', growthValue: 0 }
      : { growth: '0.0%', growthValue: 0 }
  }

  const changePercent = ((currentVol - previousTierVolume) / previousTierVolume) * 100
  const clamped = Math.max(-99, Math.min(999, changePercent))

  // Show human-readable labels for extreme values
  if (clamped >= 999) return { growth: '999%+', growthValue: clamped }
  if (clamped <= -99) return { growth: '-99%+', growthValue: clamped }

  const sign = clamped >= 0 ? '+' : ''
  return { growth: `${sign}${clamped.toFixed(1)}%`, growthValue: clamped }
}

// --- Main blockchain fetch ---

async function fetchFromBlockchain(): Promise<HotspotData> {
  const latestBlock = await getLatestBlock()
  const currentBlockNum = latestBlock.number

  // Two 1-hour windows for growth comparison
  const currentRange = {
    unit: 'block' as const,
    from: currentBlockNum - BLOCKS_PER_PERIOD,
    to: currentBlockNum,
  }
  const previousRange = {
    unit: 'block' as const,
    from: currentBlockNum - BLOCKS_PER_PERIOD * 2,
    to: currentBlockNum - BLOCKS_PER_PERIOD,
  }

  // Fetch transfers in batches to get more data without hitting rate limits
  async function fetchBatched(range: typeof currentRange): Promise<ReturnType<typeof getTransfers> extends Promise<infer T> ? T : never> {
    const all: Awaited<ReturnType<typeof getTransfers>> = []
    for (let i = 0; i < TRANSFERS_BATCHES; i++) {
      const batch = await getTransfers({
        offset: i * TRANSFERS_BATCH_SIZE,
        limit: TRANSFERS_BATCH_SIZE,
        range,
      })
      all.push(...batch)
      if (batch.length < TRANSFERS_BATCH_SIZE) break // no more data
    }
    return all
  }

  // Fetch both periods — sequential to avoid rate limits
  const currentTransfers = await fetchBatched(currentRange)
  const previousTransfers = await fetchBatched(previousRange)

  if (!currentTransfers || currentTransfers.length === 0) {
    throw new Error('No transfers returned from API for current period')
  }

  // Analyze both periods
  const currentStats = analyzeTransfers(currentTransfers)
  const previousStats = analyzeTransfers(previousTransfers)

  // Sort by tx count descending
  const sortedWallets = Array.from(currentStats.entries())
    .sort((a, b) => b[1].txCount - a[1].txCount)

  // Enrich top wallets with contract info (hasCode)
  await enrichWithContractInfo(currentStats, sortedWallets.map(([addr]) => addr))

  // --- Categorize wallets ---
  // Split into contracts vs regular wallets first, then by activity level
  const contracts = sortedWallets.filter(([, s]) => s.isContract === true)
  const regularWallets = sortedWallets.filter(([, s]) => s.isContract !== true)

  // Among regular wallets, split by volume: top 20% = whales
  const whaleThreshold = Math.max(1, Math.ceil(regularWallets.length * 0.2))
  const whaleWallets = regularWallets.slice(0, whaleThreshold)
  const activeTraders = regularWallets.slice(whaleThreshold).filter(([, s]) => s.txCount >= 2)
  const generalWallets = regularWallets.slice(whaleThreshold).filter(([, s]) => s.txCount < 2)

  // --- Same categorization for previous period for growth comparison ---
  const prevSorted = Array.from(previousStats.entries())
    .sort((a, b) => b[1].txCount - a[1].txCount)

  // Enrich previous period's top wallets with contract info too,
  // so we don't miss contracts that were active before but not now
  await enrichWithContractInfo(previousStats, prevSorted.map(([addr]) => addr))

  // Combine contract addresses from both periods for accurate categorization
  const contractAddrs = new Set([
    ...contracts.map(([addr]) => addr),
    ...prevSorted.filter(([, s]) => s.isContract === true).map(([addr]) => addr),
  ])
  const prevContracts = prevSorted.filter(([addr]) => contractAddrs.has(addr))
  const prevRegular = prevSorted.filter(([addr]) => !contractAddrs.has(addr))
  const prevWhaleThreshold = Math.max(1, Math.ceil(prevRegular.length * 0.2))
  const prevWhales = prevRegular.slice(0, prevWhaleThreshold)
  const prevActive = prevRegular.slice(prevWhaleThreshold).filter(([, s]) => s.txCount >= 2)
  const prevGeneral = prevRegular.slice(prevWhaleThreshold).filter(([, s]) => s.txCount < 2)

  // Previous tier volumes for growth comparison
  const prevContractVol = prevContracts.reduce((s, [, st]) => s + st.totalVolume, 0)
  const prevWhaleVol = prevWhales.reduce((s, [, st]) => s + st.totalVolume, 0)
  const prevActiveVol = prevActive.reduce((s, [, st]) => s + st.totalVolume, 0)
  const prevGeneralVol = prevGeneral.reduce((s, [, st]) => s + st.totalVolume, 0)

  // --- Build 4 clusters matching wireframe categories ---
  const clusters: WalletCluster[] = []
  let clusterIdx = 0

  // Helper: compute activity level from data — avg tx count per wallet + growth
  function deriveActivity(
    entries: Array<[string, WalletStats]>,
    growthValue: number
  ): 'high' | 'medium' | 'low' {
    if (entries.length === 0) return 'low'
    const avgTx = entries.reduce((s, [, st]) => s + st.txCount, 0) / entries.length
    // High: avg 3+ tx per wallet or growth > 200%
    if (avgTx >= 3 || growthValue > 200) return 'high'
    // Medium: avg 1.5+ tx per wallet or growth > 50%
    if (avgTx >= 1.5 || growthValue > 50) return 'medium'
    return 'low'
  }

  // Cluster 1: Smart Contracts (Exchange Hub / DeFi)
  {
    const entries = contracts
    const vol = entries.reduce((s, [, st]) => s + st.totalVolume, 0)
    const g = computeVolumeGrowth(entries, previousStats, prevContractVol)
    clusters.push({
      id: ++clusterIdx,
      name: 'Smart Contracts',
      wallets: entries.length,
      volume: formatLargeVET(vol),
      volumeRaw: vol,
      activity: deriveActivity(entries, g.growthValue),
      growth: g.growth,
      growthValue: g.growthValue,
      topAddresses: entries.slice(0, 3).map(([addr]) => addr),
    })
  }

  // Cluster 2: Whale Wallets (top 20% by volume)
  {
    const entries = whaleWallets
    const vol = entries.reduce((s, [, st]) => s + st.totalVolume, 0)
    const g = computeVolumeGrowth(entries, previousStats, prevWhaleVol)
    clusters.push({
      id: ++clusterIdx,
      name: 'Whale Wallets',
      wallets: entries.length,
      volume: formatLargeVET(vol),
      volumeRaw: vol,
      activity: deriveActivity(entries, g.growthValue),
      growth: g.growth,
      growthValue: g.growthValue,
      topAddresses: entries.slice(0, 3).map(([addr]) => addr),
    })
  }

  // Cluster 3: Active Traders (regular wallets with 2+ tx)
  {
    const entries = activeTraders
    const vol = entries.reduce((s, [, st]) => s + st.totalVolume, 0)
    const g = computeVolumeGrowth(entries, previousStats, prevActiveVol)
    clusters.push({
      id: ++clusterIdx,
      name: 'Active Traders',
      wallets: entries.length,
      volume: formatLargeVET(vol),
      volumeRaw: vol,
      activity: deriveActivity(entries, g.growthValue),
      growth: g.growth,
      growthValue: g.growthValue,
      topAddresses: entries.slice(0, 3).map(([addr]) => addr),
    })
  }

  // Cluster 4: General Wallets (single-tx regular wallets)
  {
    const entries = generalWallets
    const vol = entries.reduce((s, [, st]) => s + st.totalVolume, 0)
    const g = computeVolumeGrowth(entries, previousStats, prevGeneralVol)
    clusters.push({
      id: ++clusterIdx,
      name: 'General Wallets',
      wallets: entries.length,
      volume: formatLargeVET(vol),
      volumeRaw: vol,
      activity: deriveActivity(entries, g.growthValue),
      growth: g.growth,
      growthValue: g.growthValue,
      topAddresses: entries.slice(0, 3).map(([addr]) => addr),
    })
  }

  // --- Activity Zones (top 3 clusters by volume) ---
  const clustersByVolume = [...clusters].sort((a, b) => b.volumeRaw - a.volumeRaw)
  const zoneLabels = ['Exchange Hub', 'Trading Center', 'Network Pool']
  const zones: ActivityZone[] = clustersByVolume.slice(0, 3).map((cluster, idx) => ({
    zone: `${zoneLabels[idx]} — ${cluster.name}`,
    activity: cluster.wallets,
    growth: cluster.growth,
    growthValue: cluster.growthValue,
    type: `${cluster.wallets} wallets, ${cluster.volume}`,
    topAddress: cluster.topAddresses[0] || '',
  }))

  // --- Activity Distribution ---
  const totalVolume = clusters.reduce((s, c) => s + c.volumeRaw, 0)
  const distribution: ActivityDistribution[] = clusters.map((cluster, idx) => {
    let pct = totalVolume > 0 ? Math.round((cluster.volumeRaw / totalVolume) * 100) : 25
    // Ensure minimum 1% so the bar is always visible
    if (pct < 1 && cluster.volumeRaw > 0) pct = 1
    const colors = ['bg-primary-500', 'bg-orange-500', 'bg-yellow-500', 'bg-green-500']
    return {
      label: cluster.name,
      percentage: pct,
      color: colors[idx] || 'bg-gray-500',
    }
  })

  // Normalize percentages to sum to 100
  const totalPct = distribution.reduce((s, d) => s + d.percentage, 0)
  if (totalPct > 0 && totalPct !== 100) {
    // Find the largest bar and adjust it
    const largest = distribution.reduce((prev, curr) => curr.percentage > prev.percentage ? curr : prev)
    largest.percentage += (100 - totalPct)
  }

  // --- Live stats ---
  // liveTransactions = total transfers analyzed in the current 1-hour window
  const liveTransactions = currentTransfers.length

  // txPerMinute: calculate from actual time span, cap at a reasonable number
  const timestamps = currentTransfers.map(t => t.meta.blockTimestamp).sort((a, b) => a - b)
  const timeSpanSeconds = timestamps.length > 1
    ? Math.max(timestamps[timestamps.length - 1] - timestamps[0], 1)
    : 3600 // default to 1 hour if only 1 transfer
  const rawTxPerMin = Math.round((currentTransfers.length / timeSpanSeconds) * 60)
  const txPerMinute = Math.min(rawTxPerMin, 9999) // cap so it doesn't look broken

  const totalWallets = currentStats.size

  // avgZoneSize: actual average wallets per cluster (not weighted score)
  const avgZoneSize = clusters.length > 0
    ? Math.round(clusters.reduce((s, c) => s + c.wallets, 0) / clusters.length)
    : 0

  // Wallet activity map for heatmap (top 50 wallets)
  const walletActivityMap = sortedWallets.slice(0, 50).map(([address, stats]) => ({
    address,
    txCount: stats.txCount,
    totalVolume: stats.totalVolume,
  }))

  const hotspotCount = sortedWallets.filter(([, s]) => s.txCount >= 4).length

  // peakZone: short label for the stat card
  const peakZoneName = clustersByVolume[0]?.name || 'N/A'

  return {
    clusters,
    zones,
    distribution,
    liveTransactions,
    txPerMinute,
    totalClusters: clusters.length,
    totalWallets,
    totalVolume: formatLargeVET(totalVolume),
    avgZoneSize,
    peakZone: peakZoneName,
    avgIntensity: hotspotCount > 0 ? Math.min(99, Math.round((hotspotCount / totalWallets) * 100 * 5)) : 50,
    hotspotCount: Math.max(hotspotCount, 1),
    walletActivityMap,
    graph: createEmptyHotspotGraph('1h'),
    timestamp: Date.now(),
  }
}

// --- Helpers ---

function formatLargeVET(amount: number): string {
  if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(1)}M VET`
  if (amount >= 1_000) return `${(amount / 1_000).toFixed(1)}K VET`
  return `${Math.round(amount)} VET`
}

function getCachedData(): HotspotData | null {
  try {
    if (typeof window === 'undefined') return null
    const cached = localStorage.getItem(CACHE_KEY)
    if (!cached) return null

    const { data, expiresAt }: CachedHotspotData = JSON.parse(cached)
    if (Date.now() > expiresAt) {
      localStorage.removeItem(CACHE_KEY)
      return null
    }
    return data
  } catch {
    return null
  }
}

function setCachedData(data: HotspotData): void {
  try {
    if (typeof window === 'undefined') return
    localStorage.setItem(CACHE_KEY, JSON.stringify({
      data,
      expiresAt: Date.now() + CACHE_DURATION,
    }))
  } catch {
    // localStorage may be unavailable
  }
}

export function clearHotspotCache(): void {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(CACHE_KEY)
  }
}

// --- Fallback data ---

function getFallbackData(): HotspotData {
  return {
    clusters: [
      { id: 1, name: 'Smart Contracts', wallets: 0, volume: '-- VET', volumeRaw: 0, activity: 'high', growth: '--%', growthValue: 0, topAddresses: [] },
      { id: 2, name: 'Whale Wallets', wallets: 0, volume: '-- VET', volumeRaw: 0, activity: 'high', growth: '--%', growthValue: 0, topAddresses: [] },
      { id: 3, name: 'Active Traders', wallets: 0, volume: '-- VET', volumeRaw: 0, activity: 'medium', growth: '--%', growthValue: 0, topAddresses: [] },
      { id: 4, name: 'General Wallets', wallets: 0, volume: '-- VET', volumeRaw: 0, activity: 'low', growth: '--%', growthValue: 0, topAddresses: [] },
    ],
    zones: [
      { zone: 'Exchange Hub — Smart Contracts', activity: 0, growth: '--%', growthValue: 0, type: 'Loading...', topAddress: '' },
      { zone: 'Trading Center — Whale Wallets', activity: 0, growth: '--%', growthValue: 0, type: 'Loading...', topAddress: '' },
      { zone: 'Network Pool — Active Traders', activity: 0, growth: '--%', growthValue: 0, type: 'Loading...', topAddress: '' },
    ],
    distribution: [
      { label: 'Smart Contracts', percentage: 25, color: 'bg-primary-500' },
      { label: 'Whale Wallets', percentage: 25, color: 'bg-orange-500' },
      { label: 'Active Traders', percentage: 25, color: 'bg-yellow-500' },
      { label: 'General Wallets', percentage: 25, color: 'bg-green-500' },
    ],
    liveTransactions: 0,
    txPerMinute: 0,
    totalClusters: 0,
    totalWallets: 0,
    totalVolume: '-- VET',
    avgZoneSize: 0,
    peakZone: '--',
    avgIntensity: 0,
    hotspotCount: 0,
    walletActivityMap: [],
    graph: createEmptyHotspotGraph('1h'),
    timestamp: Date.now(),
  }
}
