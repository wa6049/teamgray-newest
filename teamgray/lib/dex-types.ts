// ─────────────────────────────────────────────────────────────────────────────
// VeChain DEX Analytics — Shared TypeScript Interfaces
// Used by both the backend service layer AND the frontend hooks/components
// ─────────────────────────────────────────────────────────────────────────────

export type TimeRange = '24h' | '7d' | '30d'

// ─── Supported DEX identifiers (must match dex-service registry) ─────────────

export type DexKey = 'VeSwap' | 'Vexchange (v2)' | 'DThor Swap' | 'BetterSwap'

// ─── /api/dex/overview response ──────────────────────────────────────────────

export interface DEXOverviewResponse {
  totalVolume: string
  volumeChange: number
  activeTraders: number
  tradersChange: number
  totalTransactions: number
  txChange: number
  avgTradeSize: string
  avgChange: number
  timestamp: number
}

// ─── Raw VeChain /logs/event response item ───────────────────────────────────

export interface VeChainEventLog {
  address: string
  topics: string[]
  data: string
  meta: {
    blockID: string
    blockNumber: number
    blockTimestamp: number
    txID: string
    txOrigin: string
    clauseIndex: number
  }
}

// ─── Decoded Swap event ───────────────────────────────────────────────────────

export interface DecodedSwap {
  pairAddress: string
  sender: string
  to: string
  amount0In: bigint
  amount1In: bigint
  amount0Out: bigint
  amount1Out: bigint
  blockNumber: number
  blockTimestamp: number
  txID: string
}

// ─── DEX Comparison ──────────────────────────────────────────────────────────

export interface DEXComparisonItem {
  name: string
  factoryAddress: string
  volume: string
  volumeRaw: number
  users: number
  trades: number
  tvl: string
  marketShare: number
  change: number
}

export interface DEXComparisonResponse {
  dexes: DEXComparisonItem[]
  timestamp: number
}

// ─── Top Trading Pairs ───────────────────────────────────────────────────────

export interface TradingPairItem {
  pairAddress: string
  token0Symbol: string
  token1Symbol: string
  dexName: string
  volume24h: string
  tradeCount: number
  currentPrice: string
  priceChange: number
  dexUrl: string
}

export interface TopPairsResponse {
  pairs: TradingPairItem[]
  summary: {
    totalActivePairs: number
    totalVolume: string
  }
  timestamp: number
}

// ─── /api/dex/detail response ───────────────────────────────────────────────

export interface DexDetailResponse {
  dex: {
    name: DexKey
    routerAddress: string
    factoryAddress: string
    websiteUrl: string
    discoveredPairs: number
  }
  metrics: {
    volume: string
    volumeRaw: number
    volumeChange: number
    activeTraders: number
    tradersChange: number
    trades: number
    tradesChange: number
    tvl: string
    tvlRaw: number
    marketShare: number
  }
  volumeSeries: Array<{ label: string; volume: number }>
  topPairs: Array<{
    pairAddress: string
    pairSymbol: string
    volume: string
    volumeRaw: number
    trades: number
    change: number
    dexUrl: string
  }>
  recentTrades: Array<{
    txID: string
    pairSymbol: string
    direction: 'BUY' | 'SELL'
    amountIn: string
    amountOut: string
    timeAgo: string
    blockTimestamp: number
  }>
  timestamp: number
}

// ─── In-memory cache entry ───────────────────────────────────────────────────

export interface CacheEntry<T> {
  data: T
  cachedAt: number
}