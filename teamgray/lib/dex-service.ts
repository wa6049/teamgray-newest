import axios from 'axios'
import { NODE_URL } from './config'
import { supabaseAdmin } from './db-admin'
import type {
  TimeRange,
  DexKey,
  DEXOverviewResponse,
  DEXComparisonResponse,
  DEXComparisonItem,
  TopPairsResponse,
  TradingPairItem,
  VeChainEventLog,
  DecodedSwap,
  CacheEntry,
  DexDetailResponse,
} from './dex-types'

// ─── Axios client ─────────────────────────────────────────────────────────────
const api = axios.create({
  baseURL: NODE_URL,
  timeout: 60_000,
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
})

// ─── Constants ────────────────────────────────────────────────────────────────
const SWAP_TOPIC0              = '0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822'
const ROUTER_FACTORY_SELECTOR  = '0xc45a0155'
const ALL_PAIRS_LENGTH         = '0x574f2ba3'
const ALL_PAIRS                = '0x1e3dd18b'
const PAIR_TOKEN0              = '0x0dfe1681'
const PAIR_TOKEN1              = '0xd21220a7'
const PAIR_GET_RESERVES        = '0x0902f1ac'
const ERC20_DECIMALS           = '0x313ce567'
const ERC20_SYMBOL             = '0x95d89b41'
const MAX_PAIRS_TO_DISCOVER    = 40
const CONTRACT_BATCH_SIZE      = 20
const PAGE_SIZE                = 1000
const MAX_CRITERIA_PER_REQUEST = 10

// ─── DEX registry ─────────────────────────────────────────────────────────────
const DEX_ROUTERS: Record<DexKey, string> = {
  VeSwap:           '0xf9a1bc92e0eeee598b9fdb45397107b1f05f6cc1',
  'Vexchange (v2)': '0x6c0a6e1d922e0e63901301573370b932ae20dadb',
  'DThor Swap':     '0xc5d347515bb834f116252d9fb062f99d2d36e750',
  BetterSwap:       '0x349ede93b675c0f0f8d7cdad74ecf1419943e6ac',
}
const DEX_WEBSITE: Record<DexKey, string> = {
  VeSwap:           'https://veswap.io',
  'Vexchange (v2)': 'https://app.vexchange.io',
  'DThor Swap':     'https://dthor.io',
  BetterSwap:       'https://betterswap.exchange',
}
const DEX_PAIR_URL: Record<DexKey, (pairAddress: string) => string> = {
  VeSwap:           (_pair) => 'https://veswap.io/#/swap',
  'Vexchange (v2)': (pair)  => `https://app.vexchange.io/#/swap?use=V2&inputCurrency=ETH&outputCurrency=${pair}`,
  'DThor Swap':     (_pair) => 'https://dthor.io/#/swap',
  BetterSwap:       (pair)  => `https://betterswap.exchange/#/swap?pairAddress=${pair}`,
}

// ─── VET-equivalent token symbols ─────────────────────────────────────────────
// These are the only tokens whose amounts can be directly treated as VET value.
// All other tokens (PEPE, Rain, SQUAD, VEME, GOLD, etc.) have their own prices
// and MUST NOT be counted as if they were VET.
const VET_SYMBOLS = new Set(['BVET', 'WVET', 'VVET', 'VET', 'VTHO'])

// ─── Time helpers ─────────────────────────────────────────────────────────────
function blocksForRange(range: TimeRange): number {
  switch (range) {
    case '24h': return 8_640
    case '7d':  return 60_480
    case '30d': return 259_200
  }
}
function secondsForRange(range: TimeRange): number {
  switch (range) {
    case '24h': return 86_400
    case '7d':  return 604_800
    case '30d': return 2_592_000
  }
}

// ─── In-memory caches ─────────────────────────────────────────────────────────
const CACHE_TTL_MS     = 60_000
const overviewCache    = new Map<string, CacheEntry<DEXOverviewResponse>>()
const comparisonCache  = new Map<string, CacheEntry<DEXComparisonResponse>>()
const dexDetailCache   = new Map<string, CacheEntry<DexDetailResponse>>()
const topPairsCache    = new Map<string, CacheEntry<TopPairsResponse>>()
const routerToFactory  = new Map<string, string>()
const factoryToPairs   = new Map<string, string[]>()

function getCached<T>(cache: Map<string, CacheEntry<T>>, key: string): T | null {
  const e = cache.get(key)
  if (!e) return null
  if (Date.now() - e.cachedAt > CACHE_TTL_MS) { cache.delete(key); return null }
  return e.data
}
function setCached<T>(cache: Map<string, CacheEntry<T>>, key: string, data: T): void {
  cache.set(key, { data, cachedAt: Date.now() })
}

// ─── Contract simulation ──────────────────────────────────────────────────────
interface ContractCallOutput {
  data: string; events: unknown[]; transfers: unknown[]
  gasUsed: number; reverted: boolean; vmError: string
}
async function simulateCalls(clauses: Array<{ to: string; data: string; value: string }>): Promise<ContractCallOutput[]> {
  const response = await api.post<ContractCallOutput[]>('/accounts/*', { clauses })
  return Array.isArray(response.data) ? response.data : []
}
function decodeUint256(hexData: string): number {
  const s = hexData.startsWith('0x') ? hexData.slice(2) : hexData
  if (!s || s.length === 0) return 0
  return parseInt(s.slice(-64), 16) || 0
}
function decodeReturnedAddress(hexData: string): string {
  const s = hexData.startsWith('0x') ? hexData.slice(2) : hexData
  return '0x' + s.slice(-40).toLowerCase()
}
function decodeAbiString(hexData: string): string | null {
  const s = hexData.startsWith('0x') ? hexData.slice(2) : hexData
  if (!s || s.length < 128) return null
  const offset    = parseInt(s.slice(0, 64), 16)
  const offsetHex = offset * 2
  if (s.length < offsetHex + 64) return null
  const len   = parseInt(s.slice(offsetHex, offsetHex + 64), 16)
  const start = offsetHex + 64
  const end   = start + len * 2
  if (s.length < end) return null
  try {
    const bytes = s.slice(start, end).match(/.{1,2}/g)?.map((b) => parseInt(b, 16)) ?? []
    return new TextDecoder().decode(new Uint8Array(bytes))
  } catch { return null }
}
function bnToFloat(raw: bigint, decimals: number): number {
  const base   = 10 ** Math.min(decimals, 18)
  const cut    = decimals > 18 ? decimals - 18 : 0
  const scaled = raw / BigInt(10 ** cut)
  return Number(scaled) / base
}

// ─── Router / Factory / Pair discovery ───────────────────────────────────────
async function getFactoryFromRouter(router: string): Promise<string | null> {
  const r = router.toLowerCase()
  const cached = routerToFactory.get(r)
  if (cached) return cached
  const [out] = await simulateCalls([{ to: r, data: ROUTER_FACTORY_SELECTOR, value: '0x0' }])
  if (!out || out.reverted || !out.data || out.data === '0x') return null
  const factory = decodeReturnedAddress(out.data)
  if (factory === '0x0000000000000000000000000000000000000000') return null
  routerToFactory.set(r, factory)
  return factory
}
async function discoverPairs(factory: string): Promise<string[]> {
  const addr   = factory.toLowerCase()
  const cached = factoryToPairs.get(addr)
  if (cached && cached.length) return cached
  const [lenOut] = await simulateCalls([{ to: addr, data: ALL_PAIRS_LENGTH, value: '0x0' }])
  if (!lenOut || lenOut.reverted || !lenOut.data || lenOut.data === '0x') return []
  const total = decodeUint256(lenOut.data)
  if (!total) return []
  const count      = Math.min(total, MAX_PAIRS_TO_DISCOVER)
  const allClauses = Array.from({ length: count }, (_, i) => ({
    to: addr, data: ALL_PAIRS + i.toString(16).padStart(64, '0'), value: '0x0',
  }))
  const pairs: string[] = []
  for (let start = 0; start < allClauses.length; start += CONTRACT_BATCH_SIZE) {
    const outputs = await simulateCalls(allClauses.slice(start, start + CONTRACT_BATCH_SIZE))
    for (const out of outputs) {
      if (out && !out.reverted && out.data && out.data.length >= 42) {
        const a = decodeReturnedAddress(out.data)
        if (a !== '0x0000000000000000000000000000000000000000') pairs.push(a)
      }
    }
  }
  factoryToPairs.set(addr, pairs)
  return pairs
}

// ─── Live swap event fetching (24h only) ─────────────────────────────────────
async function fetchSwapEvents(fromBlock: number, toBlock: number, pairAddresses: string[]): Promise<VeChainEventLog[]> {
  if (!pairAddresses.length) return []
  const fullCriteria = pairAddresses.map((address) => ({ address, topic0: SWAP_TOPIC0 }))
  const allEvents: VeChainEventLog[] = []
  async function post(criteriaSet: { address: string; topic0: string }[], f: number, t: number): Promise<VeChainEventLog[]> {
    const response = await api.post<VeChainEventLog[]>('/logs/event', {
      range: { unit: 'block', from: f, to: t }, criteriaSet, order: 'desc', options: { limit: PAGE_SIZE },
    })
    return Array.isArray(response.data) ? response.data : []
  }
  async function fetchRange(criteriaSet: { address: string; topic0: string }[], f: number, t: number): Promise<VeChainEventLog[]> {
    try {
      const events = await post(criteriaSet, f, t)
      if (events.length < PAGE_SIZE) return events
      if (f >= t) return events
      const mid   = Math.floor((f + t) / 2)
      const upper = await fetchRange(criteriaSet, mid + 1, t)
      const lower = await fetchRange(criteriaSet, f, mid)
      return upper.concat(lower)
    } catch (err) { console.error('[dex-service] fetchRange error:', err); return [] }
  }
  for (let i = 0; i < fullCriteria.length; i += MAX_CRITERIA_PER_REQUEST) {
    const evs = await fetchRange(fullCriteria.slice(i, i + MAX_CRITERIA_PER_REQUEST), fromBlock, toBlock)
    allEvents.push(...evs)
  }
  const seen   = new Set<string>()
  const unique: VeChainEventLog[] = []
  for (const ev of allEvents) {
    const key = `${ev.meta.txID}:${ev.meta.clauseIndex}:${ev.address}:${ev.meta.blockNumber}`
    if (!seen.has(key)) { seen.add(key); unique.push(ev) }
  }
  return unique
}

// ─── DB swap types ────────────────────────────────────────────────────────────
interface DbSwap {
  tx_hash: string; pair_address: string; dex_name: string
  token_in_symbol: string; token_out_symbol: string
  amount_in: string; amount_out: string
  trader_address: string; block_number: number; timestamp: string
}

// ─── Supabase swap fetching WITH PAGINATION ───────────────────────────────────
async function fetchSwapsFromDB(
  dexName:        string | null,
  range:          TimeRange,
  pairAddresses?: string[],
  previous?:      boolean,
): Promise<DbSwap[]> {
  const windowSecs = secondsForRange(range)
  const nowMs      = Date.now()
  const cutoff  = new Date(nowMs - windowSecs * (previous ? 2 : 1) * 1000).toISOString()
  const ceiling = previous ? new Date(nowMs - windowSecs * 1000).toISOString() : undefined
  const allRows: DbSwap[] = []
  const BATCH   = 1000
  let   from    = 0

  while (true) {
    let query = supabaseAdmin
      .from('dex_swaps')
      .select('tx_hash,pair_address,dex_name,token_in_symbol,token_out_symbol,amount_in,amount_out,trader_address,block_number,timestamp')
      .gte('timestamp', cutoff)
      .order('timestamp', { ascending: false })
      .range(from, from + BATCH - 1)

    if (ceiling)                                   query = query.lt('timestamp', ceiling)
    if (dexName)                                   query = query.eq('dex_name', dexName)
    if (pairAddresses && pairAddresses.length > 0) query = query.in('pair_address', pairAddresses)

    const { data, error } = await query
    if (error) { console.error('[dex-service] Supabase fetchSwapsFromDB error:', error.message); break }
    if (!data || data.length === 0) break

    allRows.push(...(data as DbSwap[]))
    if (data.length < BATCH) break
    from += BATCH
  }

  return allRows
}

// ─── DB volume approximation ──────────────────────────────────────────────────
// CRITICAL: Only count the VET-equivalent side of each swap.
// Many pairs trade non-VET tokens (Rain, PEPE, SQUAD, VEME, GOLD) which have
// massive token supplies — treating their raw amounts as VET inflates volume
// by billions. We only count BVET/WVET/VVET/VTHO since those are 1:1 with VET.
// If neither side is VET-equivalent (e.g. PEPE→GOLD), we return 0 for that swap.
function dbSwapVolumeApprox(swap: DbSwap): number {
  const symIn  = (swap.token_in_symbol  ?? '').toUpperCase().trim()
  const symOut = (swap.token_out_symbol ?? '').toUpperCase().trim()

  if (VET_SYMBOLS.has(symIn)) {
    // VET is going IN — count amount_in as the VET volume
    return Math.min(parseFloat(swap.amount_in ?? '0') / 1e18, 1_000_000)
  }
  if (VET_SYMBOLS.has(symOut)) {
    // VET is coming OUT — count amount_out as the VET volume
    return Math.min(parseFloat(swap.amount_out ?? '0') / 1e18, 1_000_000)
  }
  // Neither side is VET-equivalent (e.g. PEPE→Rain) — skip this swap for volume
  return 0
}

function aggregateDbSwaps(swaps: DbSwap[]) {
  let totalVolume = 0
  const traders   = new Set<string>()
  for (const s of swaps) {
    totalVolume += dbSwapVolumeApprox(s)
    if (s.trader_address) traders.add(s.trader_address.toLowerCase())
  }
  return { totalVolume, activeTraders: traders.size, totalTransactions: swaps.length }
}

// ─── Live swap decoder ────────────────────────────────────────────────────────
function decodeSwapData(log: VeChainEventLog): DecodedSwap | null {
  try {
    const raw = log.data.startsWith('0x') ? log.data.slice(2) : log.data
    if (raw.length < 256) return null
    return {
      pairAddress:    log.address.toLowerCase(),
      sender:         '0x' + (log.topics[1] ?? '').slice(-40),
      to:             '0x' + (log.topics[2] ?? '').slice(-40),
      amount0In:      BigInt('0x' + raw.slice(0,   64)),
      amount1In:      BigInt('0x' + raw.slice(64,  128)),
      amount0Out:     BigInt('0x' + raw.slice(128, 192)),
      amount1Out:     BigInt('0x' + raw.slice(192, 256)),
      blockNumber:    log.meta.blockNumber,
      blockTimestamp: log.meta.blockTimestamp,
      txID:           log.meta.txID,
    }
  } catch { return null }
}
function swapVolumeApprox(swap: DecodedSwap): number {
  const WEI    = BigInt(1e18)
  const ZERO   = BigInt(0)
  const leg0   = swap.amount0In > ZERO ? swap.amount0In : swap.amount0Out
  const leg1   = swap.amount1In > ZERO ? swap.amount1In : swap.amount1Out
  const bigger = leg0 > leg1 ? leg0 : leg1
  return Number(bigger / WEI)
}
function aggregateSwaps(swaps: DecodedSwap[]) {
  let totalVolume = 0
  const traderSet = new Set<string>()
  for (const swap of swaps) {
    totalVolume += swapVolumeApprox(swap)
    traderSet.add(swap.sender.toLowerCase())
    traderSet.add(swap.to.toLowerCase())
  }
  return { totalVolume, activeTraders: traderSet.size, totalTransactions: swaps.length }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function pctChange(curr: number, prev: number): number {
  if (prev === 0) return 0
  return parseFloat((((curr - prev) / prev) * 100).toFixed(1))
}
function formatVET(n: number): string {
  return `${Math.max(0, Math.floor(n)).toLocaleString()} VET`
}
function formatPct(n: number): number {
  if (!isFinite(n)) return 0
  return Math.round(n * 10) / 10
}
function buildSeries(range: TimeRange): { slots: number; stepSec: number } {
  switch (range) {
    case '24h': return { slots: 24, stepSec: 3600 }
    case '7d':  return { slots: 7,  stepSec: 86400 }
    case '30d': return { slots: 30, stepSec: 86400 }
  }
}

// ─── Public: getDEXOverview ───────────────────────────────────────────────────
export async function getDEXOverview(range: TimeRange): Promise<DEXOverviewResponse> {
  const cacheKey = `overview:${range}`
  const cached   = getCached(overviewCache, cacheKey)
  if (cached) return cached

  let current: { totalVolume: number; activeTraders: number; totalTransactions: number }
  let prev:    { totalVolume: number; activeTraders: number; totalTransactions: number }

  if (range === '24h') {
    const router  = DEX_ROUTERS['Vexchange (v2)']
    const factory = await getFactoryFromRouter(router)
    if (!factory) throw new Error('Unable to resolve factory')
    const pairs    = await discoverPairs(factory)
    const best     = await api.get<{ number: number }>('/blocks/best')
    const latest   = best.data.number
    const period   = blocksForRange(range)
    const [curLogs, prevLogs] = await Promise.all([
      fetchSwapEvents(Math.max(0, latest - period), latest, pairs),
      fetchSwapEvents(Math.max(0, latest - period * 2), latest - period - 1, pairs),
    ])
    current = aggregateSwaps(curLogs.map(decodeSwapData).filter((s): s is DecodedSwap => s !== null))
    prev    = aggregateSwaps(prevLogs.map(decodeSwapData).filter((s): s is DecodedSwap => s !== null))
  } else {
    const [curSwaps, prevSwaps] = await Promise.all([
      fetchSwapsFromDB(null, range),
      fetchSwapsFromDB(null, range, undefined, true),
    ])
    current = aggregateDbSwaps(curSwaps)
    prev    = aggregateDbSwaps(prevSwaps)
  }

  const avgCurrent  = current.totalTransactions > 0 ? current.totalVolume / current.totalTransactions : 0
  const avgPrevious = prev.totalTransactions    > 0 ? prev.totalVolume    / prev.totalTransactions    : 0

  const result: DEXOverviewResponse = {
    totalVolume:       current.totalVolume.toFixed(0),
    volumeChange:      pctChange(current.totalVolume, prev.totalVolume),
    activeTraders:     current.activeTraders,
    tradersChange:     pctChange(current.activeTraders, prev.activeTraders),
    totalTransactions: current.totalTransactions,
    txChange:          pctChange(current.totalTransactions, prev.totalTransactions),
    avgTradeSize:      avgCurrent.toFixed(0),
    avgChange:         pctChange(avgCurrent, avgPrevious),
    timestamp:         Math.floor(Date.now() / 1000),
  }
  setCached(overviewCache, cacheKey, result)
  return result
}

// ─── Public: getDEXComparison ─────────────────────────────────────────────────
export async function getDEXComparison(range: TimeRange): Promise<DEXComparisonResponse> {
  const cacheKey = `comparison:${range}`
  const cached   = getCached(comparisonCache, cacheKey)
  if (cached) return cached

  const dexKeys: DexKey[] = ['VeSwap', 'Vexchange (v2)', 'DThor Swap', 'BetterSwap']
  let perDex: Array<{ name: string; factoryAddress: string; volumeRaw: number; users: number; trades: number; change: number; tvlRaw: number }>

  if (range === '24h') {
    const best    = await api.get<{ number: number }>('/blocks/best')
    const latest  = best.data.number
    const period  = blocksForRange(range)
    const curFrom = Math.max(0, latest - period)
    const prvFrom = Math.max(0, latest - period * 2)

    const dexPairs = await Promise.all(dexKeys.map(async (name) => {
      const factory = await getFactoryFromRouter(DEX_ROUTERS[name])
      if (!factory) return null
      return { name, factory, pairs: await discoverPairs(factory) }
    }))
    const active = dexPairs.filter((d): d is NonNullable<typeof d> => !!d && d.pairs.length > 0)
    if (!active.length) throw new Error('No DEX pairs discovered')

    perDex = await Promise.all(active.map(async (dex) => {
      const [curLogs, prevLogs] = await Promise.all([
        fetchSwapEvents(curFrom, latest, dex.pairs),
        fetchSwapEvents(prvFrom, curFrom - 1, dex.pairs),
      ])
      const curAgg    = aggregateSwaps(curLogs.map(decodeSwapData).filter((s): s is DecodedSwap => s !== null))
      const prevAgg   = aggregateSwaps(prevLogs.map(decodeSwapData).filter((s): s is DecodedSwap => s !== null))
      const pm        = await fetchPairsMeta(dex.pairs)
      const tm        = await fetchTokenMeta(pm.flatMap(p => [p.token0, p.token1]))
      return { name: dex.name, factoryAddress: dex.factory, volumeRaw: curAgg.totalVolume, users: curAgg.activeTraders, trades: curAgg.totalTransactions, change: pctChange(curAgg.totalVolume, prevAgg.totalVolume), tvlRaw: computeTVLInVET(pm, tm) }
    }))
  } else {
    perDex = await Promise.all(dexKeys.map(async (name) => {
      const [cur, prev] = await Promise.all([
        fetchSwapsFromDB(name, range),
        fetchSwapsFromDB(name, range, undefined, true),
      ])
      const curAgg  = aggregateDbSwaps(cur)
      const prevAgg = aggregateDbSwaps(prev)

      let tvlRaw = 0
      try {
        const factory = await getFactoryFromRouter(DEX_ROUTERS[name])
        if (factory) {
          const pairs = await discoverPairs(factory)
          const pm    = await fetchPairsMeta(pairs)
          const tm    = await fetchTokenMeta(pm.flatMap(p => [p.token0, p.token1]))
          tvlRaw      = computeTVLInVET(pm, tm)
        }
      } catch { tvlRaw = 0 }

      const factory = await getFactoryFromRouter(DEX_ROUTERS[name]).catch(() => null)
      return { name, factoryAddress: factory ?? '', volumeRaw: curAgg.totalVolume, users: curAgg.activeTraders, trades: curAgg.totalTransactions, change: pctChange(curAgg.totalVolume, prevAgg.totalVolume), tvlRaw }
    }))
  }

  const totalVolume = perDex.reduce((s, d) => s + d.volumeRaw, 0)
  const dexes: DEXComparisonItem[] = perDex
    .map((d) => ({
      name: d.name, factoryAddress: d.factoryAddress, volumeRaw: d.volumeRaw,
      volume: formatVET(d.volumeRaw), users: d.users, trades: d.trades,
      tvl: formatVET(d.tvlRaw),
      marketShare: totalVolume > 0 ? parseFloat(((d.volumeRaw / totalVolume) * 100).toFixed(1)) : 0,
      change: d.change,
    }))
    .sort((a, b) => (b.volumeRaw ?? 0) - (a.volumeRaw ?? 0))

  const out: DEXComparisonResponse = { dexes, timestamp: Math.floor(Date.now() / 1000) }
  setCached(comparisonCache, cacheKey, out)
  return out
}

// ─── Public: getTopPairs ──────────────────────────────────────────────────────
export async function getTopPairs(range: TimeRange, limit: number = 5): Promise<TopPairsResponse> {
  const cacheKey = `pairs:${range}:${limit}`
  const hit      = getCached(topPairsCache, cacheKey)
  if (hit) return hit

  let result: TopPairsResponse

  if (range === '24h') {
    const best    = await api.get<{ number: number }>('/blocks/best')
    const latest  = best.data.number
    const period  = blocksForRange(range)
    const curFrom = Math.max(0, latest - period)
    const prvFrom = Math.max(0, latest - period * 2)

    const dexKeys: DexKey[] = ['VeSwap', 'Vexchange (v2)', 'DThor Swap', 'BetterSwap']
    const pairToDex      = new Map<string, string>()
    const allPairAddrs: string[] = []
    for (const name of dexKeys) {
      const factory = await getFactoryFromRouter(DEX_ROUTERS[name])
      if (!factory) continue
      for (const p of await discoverPairs(factory)) {
        const key = p.toLowerCase()
        if (!pairToDex.has(key)) { pairToDex.set(key, name); allPairAddrs.push(key) }
      }
    }
    if (!allPairAddrs.length) return { pairs: [], summary: { totalActivePairs: 0, totalVolume: '0 VET' }, timestamp: Math.floor(Date.now() / 1000) }

    const [curLogs, prevLogs] = await Promise.all([
      fetchSwapEvents(curFrom, latest, allPairAddrs),
      fetchSwapEvents(prvFrom, curFrom - 1, allPairAddrs),
    ])
    const curSwaps  = curLogs.map(decodeSwapData).filter((s): s is DecodedSwap => s !== null)
    const prevSwaps = prevLogs.map(decodeSwapData).filter((s): s is DecodedSwap => s !== null)

    const pairStats      = new Map<string, { volumeRaw: number; tradeCount: number; latestSwap: DecodedSwap | null; earliestSwap: DecodedSwap | null }>()
    const prevVolPerPair = new Map<string, number>()
    for (const swap of curSwaps) {
      const a = swap.pairAddress
      if (!pairStats.has(a)) pairStats.set(a, { volumeRaw: 0, tradeCount: 0, latestSwap: null, earliestSwap: null })
      const s = pairStats.get(a)!
      s.volumeRaw += swapVolumeApprox(swap); s.tradeCount++
      if (!s.latestSwap   || swap.blockTimestamp > s.latestSwap.blockTimestamp)   s.latestSwap   = swap
      if (!s.earliestSwap || swap.blockTimestamp < s.earliestSwap.blockTimestamp) s.earliestSwap = swap
    }
    for (const swap of prevSwaps) {
      const a = swap.pairAddress
      prevVolPerPair.set(a, (prevVolPerPair.get(a) ?? 0) + swapVolumeApprox(swap))
    }

    const sorted     = Array.from(pairStats.entries()).filter(([, s]) => s.tradeCount > 0).sort(([, a], [, b]) => b.volumeRaw - a.volumeRaw).slice(0, limit)
    const pm         = await fetchPairsMeta(sorted.map(([a]) => a))
    const tm         = await fetchTokenMeta(pm.flatMap(p => [p.token0, p.token1]))
    const pmMap      = new Map(pm.map(p => [p.pair, p]))

    const pairs: TradingPairItem[] = sorted.map(([addr, stats]) => {
      const meta = pmMap.get(addr)
      const t0   = meta ? tm.get(meta.token0) : undefined
      const t1   = meta ? tm.get(meta.token1) : undefined
      let currentPrice = '0'
      if (stats.latestSwap) {
        const sw   = stats.latestSwap
        const dec0 = t0?.decimals ?? 18; const dec1 = t1?.decimals ?? 18
        if (sw.amount0In > 0n && sw.amount1Out > 0n) { const i = bnToFloat(sw.amount0In, dec0); const o = bnToFloat(sw.amount1Out, dec1); if (i > 0) currentPrice = (o / i).toPrecision(6) }
        else if (sw.amount1In > 0n && sw.amount0Out > 0n) { const i = bnToFloat(sw.amount1In, dec1); const o = bnToFloat(sw.amount0Out, dec0); if (i > 0) currentPrice = (o / i).toPrecision(6) }
      }
      const ub = DEX_PAIR_URL[pairToDex.get(addr) as DexKey]
      return { pairAddress: addr, token0Symbol: t0?.symbol ?? '???', token1Symbol: t1?.symbol ?? '???', dexName: pairToDex.get(addr) ?? 'Unknown', volume24h: `${Math.round(stats.volumeRaw).toLocaleString()} VET`, tradeCount: stats.tradeCount, currentPrice, priceChange: pctChange(stats.volumeRaw, prevVolPerPair.get(addr) ?? 0), dexUrl: ub ? ub(addr) : 'https://vechainstats.com' }
    })

    const totalVol = Array.from(pairStats.values()).reduce((s, p) => s + p.volumeRaw, 0)
    result = { pairs, summary: { totalActivePairs: Array.from(pairStats.values()).filter(p => p.tradeCount > 0).length, totalVolume: `${Math.round(totalVol).toLocaleString()} VET` }, timestamp: Math.floor(Date.now() / 1000) }

  } else {
    // DB path — fetch swaps for all DEXes and compute VET volume per pair
    const [curSwaps, prevSwaps] = await Promise.all([
      fetchSwapsFromDB(null, range),
      fetchSwapsFromDB(null, range, undefined, true),
    ])

    const pairStats = new Map<string, { volumeRaw: number; tradeCount: number; dexName: string; symbols: string }>()
    const prevVolPerPair = new Map<string, number>()

    for (const sw of curSwaps) {
      const vol = dbSwapVolumeApprox(sw)
      if (vol === 0) continue
      const a = sw.pair_address
      if (!pairStats.has(a)) pairStats.set(a, { volumeRaw: 0, tradeCount: 0, dexName: sw.dex_name, symbols: `${sw.token_in_symbol}/${sw.token_out_symbol}` })
      const s = pairStats.get(a)!
      s.volumeRaw += vol; s.tradeCount++
    }
    for (const sw of prevSwaps) {
      const vol = dbSwapVolumeApprox(sw)
      if (vol === 0) continue
      const a = sw.pair_address
      prevVolPerPair.set(a, (prevVolPerPair.get(a) ?? 0) + vol)
    }

    const sorted = Array.from(pairStats.entries())
      .filter(([, s]) => s.tradeCount > 0)
      .sort(([, a], [, b]) => b.volumeRaw - a.volumeRaw)
      .slice(0, limit)

    const pairs: TradingPairItem[] = sorted.map(([addr, st]) => {
      const ub = DEX_PAIR_URL[st.dexName as DexKey]
      return {
        pairAddress:  addr,
        token0Symbol: st.symbols.split('/')[0] ?? '???',
        token1Symbol: st.symbols.split('/')[1] ?? '???',
        dexName:      st.dexName,
        volume24h:    `${Math.round(st.volumeRaw).toLocaleString()} VET`,
        tradeCount:   st.tradeCount,
        currentPrice: '0',
        priceChange:  pctChange(st.volumeRaw, prevVolPerPair.get(addr) ?? 0),
        dexUrl:       ub ? ub(addr) : 'https://vechainstats.com',
      }
    })

    const totalVol = Array.from(pairStats.values()).reduce((s, p) => s + p.volumeRaw, 0)
    result = {
      pairs,
      summary: { totalActivePairs: pairStats.size, totalVolume: `${Math.round(totalVol).toLocaleString()} VET` },
      timestamp: Math.floor(Date.now() / 1000),
    }
  }

  setCached(topPairsCache, cacheKey, result)
  return result
}

// ─── Public: getDexDetail ─────────────────────────────────────────────────────
export async function getDexDetail(dex: DexKey, range: TimeRange): Promise<DexDetailResponse> {
  const cacheKey = `dex-detail:${dex}:${range}`
  const hit      = getCached(dexDetailCache, cacheKey)
  if (hit) return hit

  const routerAddress  = DEX_ROUTERS[dex]
  const factoryAddress = await getFactoryFromRouter(routerAddress)
  if (!factoryAddress) throw new Error(`Failed to resolve factory for ${dex}`)
  const pairs = await discoverPairs(factoryAddress)
  if (!pairs.length) throw new Error(`No pairs discovered for ${dex}`)

  const pm     = await fetchPairsMeta(pairs)
  const tm     = await fetchTokenMeta(pm.flatMap(p => [p.token0, p.token1]))
  const tvlRaw = computeTVLInVET(pm, tm)

  let curAgg:  { totalVolume: number; activeTraders: number; totalTransactions: number }
  let prevAgg: { totalVolume: number; activeTraders: number; totalTransactions: number }
  let volumeSeries: Array<{ label: string; volume: number }>
  let topPairs: DexDetailResponse['topPairs']
  let recentTrades: DexDetailResponse['recentTrades']

  const now = Math.floor(Date.now() / 1000)

  if (range === '24h') {
    const best    = await api.get<{ number: number }>('/blocks/best')
    const latest  = best.data.number
    const period  = blocksForRange(range)
    const curFrom = Math.max(0, latest - period)
    const prvFrom = Math.max(0, latest - period * 2)

    const [curLogs, prevLogs] = await Promise.all([
      fetchSwapEvents(curFrom, latest, pairs),
      fetchSwapEvents(prvFrom, curFrom - 1, pairs),
    ])
    const curSwaps  = curLogs.map(decodeSwapData).filter((s): s is DecodedSwap => s !== null)
    const prevSwaps = prevLogs.map(decodeSwapData).filter((s): s is DecodedSwap => s !== null)
    curAgg  = aggregateSwaps(curSwaps)
    prevAgg = aggregateSwaps(prevSwaps)

    const { slots, stepSec } = buildSeries(range)
    const buckets = Array.from({ length: slots }, () => 0)
    for (const sw of curSwaps) { const idx = Math.min(slots-1, Math.max(0, (slots-1) - Math.floor(Math.max(0, now - sw.blockTimestamp) / stepSec))); buckets[idx] += swapVolumeApprox(sw) }
    volumeSeries = buckets.map((v, i) => ({ label: String(i).padStart(2, '0') + ':00', volume: v }))

    const volByPair    = new Map<string, { volumeRaw: number; trades: number }>()
    const prevVolByPair = new Map<string, number>()
    for (const sw of curSwaps) { const a = sw.pairAddress.toLowerCase(); const c = volByPair.get(a) ?? { volumeRaw: 0, trades: 0 }; c.volumeRaw += swapVolumeApprox(sw); c.trades++; volByPair.set(a, c) }
    for (const sw of prevSwaps) { const a = sw.pairAddress.toLowerCase(); prevVolByPair.set(a, (prevVolByPair.get(a) ?? 0) + swapVolumeApprox(sw)) }

    const topAddrs    = [...volByPair.entries()].sort((a, b) => b[1].volumeRaw - a[1].volumeRaw).slice(0, 5).map(([a]) => a)
    const tpm         = await fetchPairsMeta(topAddrs)
    const ttm         = await fetchTokenMeta(tpm.flatMap(p => [p.token0, p.token1]))
    const symMap      = new Map<string, string>()
    for (const p of tpm) symMap.set(p.pair.toLowerCase(), `${ttm.get(p.token0)?.symbol ?? '???'}/${ttm.get(p.token1)?.symbol ?? '???'}`)
    const ub = DEX_PAIR_URL[dex]
    topPairs = topAddrs.map(addr => { const st = volByPair.get(addr) ?? { volumeRaw: 0, trades: 0 }; return { pairAddress: addr, pairSymbol: symMap.get(addr) ?? addr.slice(0,6)+'…'+addr.slice(-4), volumeRaw: st.volumeRaw, volume: formatVET(st.volumeRaw), trades: st.trades, change: pctChange(st.volumeRaw, prevVolByPair.get(addr) ?? 0), dexUrl: ub ? ub(addr) : 'https://vechainstats.com' } })

    const pmMap = new Map(pm.map(p => [p.pair.toLowerCase(), p]))
    recentTrades = [...curSwaps].sort((a, b) => b.blockTimestamp - a.blockTimestamp).slice(0, 20).map(sw => {
      const p    = pmMap.get(sw.pairAddress.toLowerCase())
      const t0   = p ? tm.get(p.token0) : undefined; const t1 = p ? tm.get(p.token1) : undefined
      const tok0 = { symbol: t0?.symbol ?? '???', decimals: t0?.decimals ?? 18 }; const tok1 = { symbol: t1?.symbol ?? '???', decimals: t1?.decimals ?? 18 }
      const isBuy = sw.amount0In > 0n
      const secsAgo = Math.max(0, now - sw.blockTimestamp)
      const timeAgo = secsAgo < 60 ? `${secsAgo}s ago` : secsAgo < 3600 ? `${Math.floor(secsAgo/60)}m ago` : `${Math.floor(secsAgo/3600)}h ago`
      return { txID: sw.txID, pairSymbol: p ? `${tok0.symbol}/${tok1.symbol}` : sw.pairAddress.slice(0,6)+'…'+sw.pairAddress.slice(-4), direction: (isBuy ? 'BUY' : 'SELL') as 'BUY'|'SELL', amountIn: isBuy ? `${bnToFloat(sw.amount0In,tok0.decimals).toFixed(2)} ${tok0.symbol}` : `${bnToFloat(sw.amount1In,tok1.decimals).toFixed(2)} ${tok1.symbol}`, amountOut: isBuy ? `${bnToFloat(sw.amount1Out,tok1.decimals).toFixed(2)} ${tok1.symbol}` : `${bnToFloat(sw.amount0Out,tok0.decimals).toFixed(2)} ${tok0.symbol}`, timeAgo, blockTimestamp: sw.blockTimestamp }
    })

  } else {
    const [dbCur, dbPrev] = await Promise.all([
      fetchSwapsFromDB(dex, range),
      fetchSwapsFromDB(dex, range, undefined, true),
    ])
    const ca  = aggregateDbSwaps(dbCur)
    const pa  = aggregateDbSwaps(dbPrev)
    curAgg    = { totalVolume: ca.totalVolume,  activeTraders: ca.activeTraders,  totalTransactions: ca.totalTransactions }
    prevAgg   = { totalVolume: pa.totalVolume, activeTraders: pa.activeTraders, totalTransactions: pa.totalTransactions }

    const { slots, stepSec } = buildSeries(range)
    const buckets = Array.from({ length: slots }, () => 0)
    for (const sw of dbCur) { const ts = Math.floor(new Date(sw.timestamp).getTime()/1000); const idx = Math.min(slots-1, Math.max(0, (slots-1) - Math.floor(Math.max(0, now-ts)/stepSec))); buckets[idx] += dbSwapVolumeApprox(sw) }
    volumeSeries = buckets.map((v, i) => { const d = (slots-1)-i; return { label: d === 0 ? 'Today' : `${d}d ago`, volume: v } })

    const pairVol = new Map<string, { volumeRaw: number; trades: number; symbols: string }>()
    for (const sw of dbCur) {
      const vol = dbSwapVolumeApprox(sw)
      if (vol === 0) continue
      const a = sw.pair_address; const c = pairVol.get(a) ?? { volumeRaw: 0, trades: 0, symbols: `${sw.token_in_symbol}/${sw.token_out_symbol}` }
      c.volumeRaw += vol; c.trades++; pairVol.set(a, c)
    }
    const ub = DEX_PAIR_URL[dex]
    topPairs = [...pairVol.entries()].sort((a, b) => b[1].volumeRaw - a[1].volumeRaw).slice(0, 5).map(([addr, st]) => ({ pairAddress: addr, pairSymbol: st.symbols, volumeRaw: st.volumeRaw, volume: formatVET(st.volumeRaw), trades: st.trades, change: 0, dexUrl: ub ? ub(addr) : 'https://vechainstats.com' }))

    recentTrades = dbCur.slice(0, 20).map(sw => {
      const ts = Math.floor(new Date(sw.timestamp).getTime()/1000)
      const secsAgo = Math.max(0, now - ts)
      const timeAgo = secsAgo < 60 ? `${secsAgo}s ago` : secsAgo < 3600 ? `${Math.floor(secsAgo/60)}m ago` : `${Math.floor(secsAgo/3600)}h ago`
      return { txID: sw.tx_hash, pairSymbol: `${sw.token_in_symbol}/${sw.token_out_symbol}`, direction: 'BUY' as 'BUY'|'SELL', amountIn: `${(parseFloat(sw.amount_in)/1e18).toFixed(2)} ${sw.token_in_symbol}`, amountOut: `${(parseFloat(sw.amount_out)/1e18).toFixed(2)} ${sw.token_out_symbol}`, timeAgo, blockTimestamp: ts }
    })
  }

  let marketShare = 0
  try { const comp = await getDEXComparison(range); marketShare = comp.dexes.find(d => d.name === dex)?.marketShare ?? 0 } catch { marketShare = 0 }

  const out: DexDetailResponse = {
    dex: { name: dex, routerAddress, factoryAddress, websiteUrl: DEX_WEBSITE[dex] ?? 'https://vechainstats.com', discoveredPairs: pairs.length },
    metrics: { volume: formatVET(curAgg.totalVolume), volumeRaw: curAgg.totalVolume, volumeChange: formatPct(pctChange(curAgg.totalVolume, prevAgg.totalVolume)), activeTraders: curAgg.activeTraders, tradersChange: formatPct(pctChange(curAgg.activeTraders, prevAgg.activeTraders)), trades: curAgg.totalTransactions, tradesChange: formatPct(pctChange(curAgg.totalTransactions, prevAgg.totalTransactions)), tvl: formatVET(tvlRaw), tvlRaw, marketShare: formatPct(marketShare) },
    volumeSeries, topPairs, recentTrades, timestamp: Math.floor(Date.now() / 1000),
  }
  setCached(dexDetailCache, cacheKey, out)
  return out
}

// ─── TVL helpers ──────────────────────────────────────────────────────────────
type PairMeta  = { pair: string; token0: string; token1: string; reserve0: bigint; reserve1: bigint }
type TokenMeta = { addr: string; decimals: number; symbol: string | null }

async function fetchPairsMeta(pairs: string[]): Promise<PairMeta[]> {
  const sample  = pairs.slice(0, MAX_PAIRS_TO_DISCOVER)
  const clauses: Array<{ to: string; data: string; value: string }> = []
  for (const p of sample) { clauses.push({ to: p, data: PAIR_TOKEN0, value: '0x0' }, { to: p, data: PAIR_TOKEN1, value: '0x0' }, { to: p, data: PAIR_GET_RESERVES, value: '0x0' }) }
  const outs: ContractCallOutput[] = []
  for (let i = 0; i < clauses.length; i += CONTRACT_BATCH_SIZE) outs.push(...(await simulateCalls(clauses.slice(i, i + CONTRACT_BATCH_SIZE))))
  const metas: PairMeta[] = []
  for (let i = 0; i < sample.length; i++) {
    const p = sample[i]; const o0 = outs[i*3]; const o1 = outs[i*3+1]; const or = outs[i*3+2]
    if (!o0||!o1||!or||o0.reverted||o1.reverted||or.reverted) continue
    if (!o0.data||!o1.data||!or.data||o0.data==='0x'||o1.data==='0x'||or.data==='0x') continue
    const r = or.data.startsWith('0x') ? or.data.slice(2) : or.data
    if (r.length < 128) continue
    metas.push({ pair: p.toLowerCase(), token0: decodeReturnedAddress(o0.data), token1: decodeReturnedAddress(o1.data), reserve0: BigInt('0x'+r.slice(0,64)), reserve1: BigInt('0x'+r.slice(64,128)) })
  }
  return metas
}

async function fetchTokenMeta(tokenAddrs: string[]): Promise<Map<string, TokenMeta>> {
  const uniq    = Array.from(new Set(tokenAddrs.map(a => a.toLowerCase())))
  const clauses: Array<{ to: string; data: string; value: string }> = []
  for (const t of uniq) { clauses.push({ to: t, data: ERC20_DECIMALS, value: '0x0' }, { to: t, data: ERC20_SYMBOL, value: '0x0' }) }
  const outs: ContractCallOutput[] = []
  for (let i = 0; i < clauses.length; i += CONTRACT_BATCH_SIZE) outs.push(...(await simulateCalls(clauses.slice(i, i + CONTRACT_BATCH_SIZE))))
  const map = new Map<string, TokenMeta>()
  for (let i = 0; i < uniq.length; i++) {
    const addr = uniq[i]; const dOut = outs[i*2]; const sOut = outs[i*2+1]
    map.set(addr, { addr, decimals: dOut&&!dOut.reverted&&dOut.data&&dOut.data!=='0x' ? decodeUint256(dOut.data) : 18, symbol: sOut&&!sOut.reverted&&sOut.data&&sOut.data!=='0x' ? decodeAbiString(sOut.data) : null })
  }
  return map
}

function isVetEquivalentSymbol(sym: string | null): boolean {
  if (!sym) return false
  const s = sym.trim().toUpperCase()
  return s === 'WVET' || s === 'VVET' || s === 'BVET' || s === 'VET'
}

function computeTVLInVET(pairs: PairMeta[], tokenMeta: Map<string, TokenMeta>): number {
  const price = new Map<string, number>()
  tokenMeta.forEach(tm => { if (isVetEquivalentSymbol(tm.symbol)) price.set(tm.addr.toLowerCase(), 1) })
  for (const p of pairs) {
    const t0 = p.token0.toLowerCase(); const t1 = p.token1.toLowerCase()
    const m0 = tokenMeta.get(t0); const m1 = tokenMeta.get(t1)
    if (!m0||!m1) continue
    const r0 = bnToFloat(p.reserve0, m0.decimals); const r1 = bnToFloat(p.reserve1, m1.decimals)
    if (r0<=0||r1<=0) continue
    if (price.get(t0)===1 && !price.has(t1)) price.set(t1, r0/r1)
    else if (price.get(t1)===1 && !price.has(t0)) price.set(t0, r1/r0)
  }
  let tvl = 0
  for (const p of pairs) {
    const t0 = p.token0.toLowerCase(); const t1 = p.token1.toLowerCase()
    const m0 = tokenMeta.get(t0); const m1 = tokenMeta.get(t1)
    if (!m0||!m1) continue
    const r0 = bnToFloat(p.reserve0, m0.decimals); const r1 = bnToFloat(p.reserve1, m1.decimals)
    if (r0<=0||r1<=0) continue
    const p0 = price.get(t0); const p1 = price.get(t1)
    if (p0===1) { tvl += 2*r0; continue }
    if (p1===1) { tvl += 2*r1; continue }
    if (p0&&p1) tvl += r0*p0 + r1*p1
  }
  return tvl
}

// ─── Public: getPairDetail ────────────────────────────────────────────────────
export interface PairDetailResponse {
  pairAddress: string; token0: { symbol: string; decimals: number; address: string }; token1: { symbol: string; decimals: number; address: string }
  dexName: string; reserve0: string; reserve1: string; tvlVET: string
  priceChart: Array<{ hour: string; price: number; volume: number }>
  recentTrades: Array<{ txID: string; direction: 'BUY'|'SELL'; amountIn: string; amountOut: string; timeAgo: string; blockTimestamp: number }>
  currentPrice: string; priceChange: number; volume24h: string; tradeCount: number; timestamp: number
}

const pairDetailCache2 = new Map<string, CacheEntry<PairDetailResponse>>()

export async function getPairDetail(pairAddress: string): Promise<PairDetailResponse> {
  const addr     = pairAddress.toLowerCase()
  const cacheKey = `detail:${addr}`
  const hit      = getCached(pairDetailCache2, cacheKey)
  if (hit) return hit

  const dexKeys: DexKey[] = ['VeSwap', 'Vexchange (v2)', 'DThor Swap', 'BetterSwap']
  let dexName = 'Unknown'
  for (const name of dexKeys) {
    const factory = await getFactoryFromRouter(DEX_ROUTERS[name])
    if (!factory) continue
    if ((await discoverPairs(factory)).map(p => p.toLowerCase()).includes(addr)) { dexName = name; break }
  }

  const pma     = await fetchPairsMeta([addr])
  const p       = pma[0]
  const tmMap   = p ? await fetchTokenMeta([p.token0, p.token1]) : new Map<string, TokenMeta>()
  const t0meta  = p ? tmMap.get(p.token0) : undefined
  const t1meta  = p ? tmMap.get(p.token1) : undefined
  const token0  = { symbol: t0meta?.symbol ?? '???', decimals: t0meta?.decimals ?? 18, address: p?.token0 ?? '' }
  const token1  = { symbol: t1meta?.symbol ?? '???', decimals: t1meta?.decimals ?? 18, address: p?.token1 ?? '' }
  const reserve0 = p ? bnToFloat(p.reserve0, token0.decimals).toFixed(4) : '0'
  const reserve1 = p ? bnToFloat(p.reserve1, token1.decimals).toFixed(4) : '0'
  let tvlVET = '0'
  if (p) {
    const r0f = bnToFloat(p.reserve0, token0.decimals); const r1f = bnToFloat(p.reserve1, token1.decimals)
    if (isVetEquivalentSymbol(token0.symbol))      tvlVET = (2*r0f).toLocaleString(undefined, { maximumFractionDigits: 0 }) + ' VET'
    else if (isVetEquivalentSymbol(token1.symbol)) tvlVET = (2*r1f).toLocaleString(undefined, { maximumFractionDigits: 0 }) + ' VET'
    else tvlVET = (r0f+r1f).toLocaleString(undefined, { maximumFractionDigits: 0 }) + ' units'
  }

  const best    = await api.get<{ number: number }>('/blocks/best')
  const latest  = best.data.number
  const [curLogs, prevLogs] = await Promise.all([
    fetchSwapEvents(Math.max(0, latest - 8640), latest, [addr]),
    fetchSwapEvents(Math.max(0, latest - 17280), latest - 8641, [addr]),
  ])
  const curSwaps  = curLogs.map(decodeSwapData).filter((s): s is DecodedSwap => s !== null)
  const prevSwaps = prevLogs.map(decodeSwapData).filter((s): s is DecodedSwap => s !== null)
  const volumeRaw = curSwaps.reduce((s, sw) => s + swapVolumeApprox(sw), 0)
  const volume24h = `${Math.round(volumeRaw).toLocaleString()} VET`
  const priceChange = pctChange(volumeRaw, prevSwaps.reduce((s, sw) => s + swapVolumeApprox(sw), 0))

  let currentPrice = '0'
  const ls = curSwaps.length > 0 ? curSwaps.reduce((a, b) => a.blockTimestamp > b.blockTimestamp ? a : b) : null
  if (ls) {
    if (ls.amount0In>0n && ls.amount1Out>0n) { const i = bnToFloat(ls.amount0In, token0.decimals); const o = bnToFloat(ls.amount1Out, token1.decimals); if (i>0) currentPrice = (o/i).toPrecision(6) }
    else if (ls.amount1In>0n && ls.amount0Out>0n) { const i = bnToFloat(ls.amount1In, token1.decimals); const o = bnToFloat(ls.amount0Out, token0.decimals); if (i>0) currentPrice = (o/i).toPrecision(6) }
  }

  const now      = Math.floor(Date.now() / 1000)
  const hourSlots: Array<{ prices: number[]; volume: number }> = Array.from({ length: 24 }, () => ({ prices: [], volume: 0 }))
  for (const sw of curSwaps) {
    const slot = Math.min(23, Math.max(0, 23 - Math.floor((now - sw.blockTimestamp) / 3600)))
    let price = 0
    if (sw.amount0In>0n && sw.amount1Out>0n) { const i = bnToFloat(sw.amount0In, token0.decimals); const o = bnToFloat(sw.amount1Out, token1.decimals); if (i>0) price = o/i }
    else if (sw.amount1In>0n && sw.amount0Out>0n) { const i = bnToFloat(sw.amount1In, token1.decimals); const o = bnToFloat(sw.amount0Out, token0.decimals); if (i>0) price = o/i }
    if (price > 0) hourSlots[slot].prices.push(price)
    hourSlots[slot].volume += swapVolumeApprox(sw)
  }
  const raw  = hourSlots.map(s => s.prices.length > 0 ? s.prices.reduce((a,b) => a+b,0)/s.prices.length : 0)
  let last   = parseFloat(currentPrice) || 0
  for (const pp of raw) { if (pp > 0) { last = pp; break } }
  const filled = raw.map(pp => { if (pp>0) { last=pp; return pp } return last })
  const priceChart = filled.map((price, i) => ({ hour: String(i).padStart(2,'0')+':00', price, volume: hourSlots[i].volume }))

  const recentTrades = [...curSwaps].sort((a,b) => b.blockTimestamp - a.blockTimestamp).slice(0,20).map(sw => {
    const isBuy = sw.amount0In > 0n
    const secsAgo = Math.max(0, now - sw.blockTimestamp)
    const timeAgo = secsAgo < 60 ? `${secsAgo}s ago` : secsAgo < 3600 ? `${Math.floor(secsAgo/60)}m ago` : `${Math.floor(secsAgo/3600)}h ago`
    return { txID: sw.txID, direction: (isBuy ? 'BUY' : 'SELL') as 'BUY'|'SELL', amountIn: isBuy ? `${bnToFloat(sw.amount0In,token0.decimals).toFixed(2)} ${token0.symbol}` : `${bnToFloat(sw.amount1In,token1.decimals).toFixed(2)} ${token1.symbol}`, amountOut: isBuy ? `${bnToFloat(sw.amount1Out,token1.decimals).toFixed(2)} ${token1.symbol}` : `${bnToFloat(sw.amount0Out,token0.decimals).toFixed(2)} ${token0.symbol}`, timeAgo, blockTimestamp: sw.blockTimestamp }
  })

  const result: PairDetailResponse = { pairAddress: addr, token0, token1, dexName, reserve0, reserve1, tvlVET, priceChart, recentTrades, currentPrice, priceChange, volume24h, tradeCount: curSwaps.length, timestamp: Math.floor(Date.now() / 1000) }
  setCached(pairDetailCache2, cacheKey, result)
  return result
}
