/**
 * VeChain DEX Historical Backfill Script
 * ────────────────────────────────────────
 * Populates dex_swaps and trading_pairs tables with 60 days of real swap history.
 *
 * Run once from terminal:
 *   cd ~/Downloads/teamgray
 *   npm run backfill
 *
 * Safe to run multiple times — uses upsert so no duplicates are created.
 * Expected runtime: 20–60 minutes depending on VeChain node speed.
 */

import { config } from 'dotenv'
import { resolve } from 'path'

config({ path: resolve(process.cwd(), '.env.local') })

import axios from 'axios'
import { createClient } from '@supabase/supabase-js'

const NODE_URL     = 'https://mainnet.vechain.org'
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('\n❌  Missing environment variables!')
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY)
const api      = axios.create({ baseURL: NODE_URL, timeout: 60_000 })

const DEX_ROUTERS: Record<string, string> = {
  'VeSwap':           '0xf9a1bc92e0eeee598b9fdb45397107b1f05f6cc1',
  'Vexchange (v2)':   '0x6c0a6e1d922e0e63901301573370b932ae20dadb',
  'DThor Swap':       '0xc5d347515bb834f116252d9fb062f99d2d36e750',
  'BetterSwap':       '0x349ede93b675c0f0f8d7cdad74ecf1419943e6ac',
}

const SWAP_TOPIC0             = '0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822'
const ROUTER_FACTORY_SELECTOR = '0xc45a0155'
const ALL_PAIRS_LENGTH        = '0x574f2ba3'
const ALL_PAIRS               = '0x1e3dd18b'
const PAIR_TOKEN0             = '0x0dfe1681'
const PAIR_TOKEN1             = '0xd21220a7'
const ERC20_SYMBOL            = '0x95d89b41'

// ─── Changed from 30 to 60 days ───────────────────────────────────────────────
const BACKFILL_DAYS   = 60
const BLOCKS_PER_DAY  = 8_640
const BACKFILL_BLOCKS = BACKFILL_DAYS * BLOCKS_PER_DAY  // ~518,400 blocks

function decodeUint256(hex: string): number {
  const s = hex.startsWith('0x') ? hex.slice(2) : hex
  return parseInt(s.slice(-64), 16) || 0
}
function decodeAddress(hex: string): string {
  const s = hex.startsWith('0x') ? hex.slice(2) : hex
  return '0x' + s.slice(-40).toLowerCase()
}
function decodeSymbol(hex: string): string | null {
  const s = hex.startsWith('0x') ? hex.slice(2) : hex
  if (s.length < 128) return null
  const offset = parseInt(s.slice(0, 64), 16) * 2
  const len    = parseInt(s.slice(offset, offset + 64), 16)
  const data   = s.slice(offset + 64, offset + 64 + len * 2)
  try {
    const bytes = data.match(/.{1,2}/g)?.map(b => parseInt(b, 16)) ?? []
    return new TextDecoder().decode(new Uint8Array(bytes))
  } catch { return null }
}

async function simulate(clauses: { to: string; data: string; value: string }[]) {
  const res = await api.post('/accounts/*', { clauses })
  return Array.isArray(res.data) ? res.data : []
}
async function getFactory(router: string): Promise<string | null> {
  const [out] = await simulate([{ to: router, data: ROUTER_FACTORY_SELECTOR, value: '0x0' }])
  if (!out || out.reverted || !out.data || out.data === '0x') return null
  const addr = decodeAddress(out.data)
  return addr === '0x0000000000000000000000000000000000000000' ? null : addr
}
async function getPairs(factory: string): Promise<string[]> {
  const [lenOut] = await simulate([{ to: factory, data: ALL_PAIRS_LENGTH, value: '0x0' }])
  if (!lenOut || lenOut.reverted) return []
  const total = Math.min(decodeUint256(lenOut.data), 40)
  const clauses = Array.from({ length: total }, (_, i) => ({
    to: factory, data: ALL_PAIRS + i.toString(16).padStart(64, '0'), value: '0x0',
  }))
  const pairs: string[] = []
  for (let i = 0; i < clauses.length; i += 20) {
    const outs = await simulate(clauses.slice(i, i + 20))
    for (const out of outs) {
      if (out && !out.reverted && out.data && out.data.length >= 42) {
        const addr = decodeAddress(out.data)
        if (addr !== '0x0000000000000000000000000000000000000000') pairs.push(addr)
      }
    }
  }
  return pairs
}
async function getTokenSymbol(address: string): Promise<string> {
  const [out] = await simulate([{ to: address, data: ERC20_SYMBOL, value: '0x0' }])
  if (!out || out.reverted || !out.data || out.data === '0x') return '???'
  return decodeSymbol(out.data) ?? '???'
}
async function getPairTokens(pair: string) {
  const outs = await simulate([
    { to: pair, data: PAIR_TOKEN0, value: '0x0' },
    { to: pair, data: PAIR_TOKEN1, value: '0x0' },
  ])
  if (!outs[0] || !outs[1] || outs[0].reverted || outs[1].reverted) return null
  return { token0: decodeAddress(outs[0].data), token1: decodeAddress(outs[1].data) }
}
async function fetchSwapEvents(from: number, to: number, pairs: string[]) {
  if (!pairs.length) return []
  const criteria = pairs.map(address => ({ address, topic0: SWAP_TOPIC0 }))
  const all: any[] = []
  for (let i = 0; i < criteria.length; i += 10) {
    try {
      const res = await api.post('/logs/event', {
        range: { unit: 'block', from, to },
        criteriaSet: criteria.slice(i, i + 10),
        order: 'desc',
        options: { limit: 1000 },
      })
      if (Array.isArray(res.data)) all.push(...res.data)
    } catch { /* skip */ }
  }
  const seen = new Set<string>()
  return all.filter(ev => {
    const key = `${ev.meta.txID}:${ev.meta.clauseIndex}:${ev.address}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
function decodeSwap(log: any) {
  const raw = log.data.startsWith('0x') ? log.data.slice(2) : log.data
  if (raw.length < 256) return null
  return {
    pairAddress:    log.address.toLowerCase(),
    amount0In:      BigInt('0x' + raw.slice(0,   64)),
    amount1In:      BigInt('0x' + raw.slice(64,  128)),
    amount0Out:     BigInt('0x' + raw.slice(128, 192)),
    amount1Out:     BigInt('0x' + raw.slice(192, 256)),
    trader:         '0x' + (log.topics[1] ?? '').slice(-40),
    blockNumber:    log.meta.blockNumber,
    blockTimestamp: log.meta.blockTimestamp,
    txID:           log.meta.txID,
  }
}

function deduplicateBatch(rows: any[]): any[] {
  const seen = new Set<string>()
  return rows.filter(row => {
    const key = `${row.tx_hash}:${row.pair_address}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

async function main() {
  console.log('\n══════════════════════════════════════════════════')
  console.log('  VeChain DEX Historical Backfill')
  console.log(`  Target: ${BACKFILL_DAYS} days (~${BACKFILL_BLOCKS.toLocaleString()} blocks)`)
  console.log(`  Supabase: ${SUPABASE_URL}`)
  console.log('══════════════════════════════════════════════════\n')

  const best = await api.get('/blocks/best')
  const latestBlock: number = best.data.number
  const fromBlock = Math.max(0, latestBlock - BACKFILL_BLOCKS)

  console.log(`Latest block:  ${latestBlock.toLocaleString()}`)
  console.log(`Backfill from: ${fromBlock.toLocaleString()}`)
  console.log(`Block range:   ${(latestBlock - fromBlock).toLocaleString()} blocks\n`)

  let totalSwapsInserted = 0
  let totalPairsUpdated  = 0

  for (const [dexName, router] of Object.entries(DEX_ROUTERS)) {
    console.log(`\n── ${dexName} ${'─'.repeat(Math.max(0, 44 - dexName.length))}`)

    const factory = await getFactory(router)
    if (!factory) { console.log('  ⚠  Could not resolve factory — skipping'); continue }
    console.log(`  Factory: ${factory}`)

    const pairs = await getPairs(factory)
    console.log(`  ${pairs.length} pairs discovered`)
    if (!pairs.length) continue

    // Fetch in 7-day chunks to keep each request manageable
    const chunkBlocks = BLOCKS_PER_DAY * 7
    const allSwaps: any[] = []

    for (let start = fromBlock; start < latestBlock; start += chunkBlocks) {
      const end = Math.min(start + chunkBlocks - 1, latestBlock)
      process.stdout.write(`  Fetching blocks ${start.toLocaleString()}–${end.toLocaleString()}... `)
      const events  = await fetchSwapEvents(start, end, pairs)
      const decoded = events.map(decodeSwap).filter(Boolean)
      allSwaps.push(...decoded)
      console.log(`${decoded.length} swaps`)
      await new Promise(r => setTimeout(r, 300))
    }

    console.log(`  Total swaps: ${allSwaps.length.toLocaleString()}`)
    if (!allSwaps.length) continue

    // Global deduplication across all chunks
    const globalSeen = new Set<string>()
    const uniqueSwaps = allSwaps.filter((s: any) => {
      const key = `${s.txID}:${s.pairAddress}`
      if (globalSeen.has(key)) return false
      globalSeen.add(key)
      return true
    })
    console.log(`  After dedup: ${uniqueSwaps.length.toLocaleString()} unique swaps`)

    const activePairs = [...new Set(uniqueSwaps.map((s: any) => s.pairAddress))]
    console.log(`  Getting token metadata for ${activePairs.length} active pairs...`)

    const pairMeta: Record<string, any> = {}
    for (const addr of activePairs) {
      const tokens = await getPairTokens(addr)
      if (!tokens) continue
      const [s0, s1] = await Promise.all([
        getTokenSymbol(tokens.token0),
        getTokenSymbol(tokens.token1),
      ])
      pairMeta[addr] = { ...tokens, token0Symbol: s0, token1Symbol: s1 }
    }

    const rows = uniqueSwaps.map((swap: any) => {
      const meta  = pairMeta[swap.pairAddress]
      const isBuy = swap.amount0In > 0n
      return {
        tx_hash:          swap.txID,
        pair_address:     swap.pairAddress,
        dex_name:         dexName,
        token_in:         isBuy ? (meta?.token0 ?? '') : (meta?.token1 ?? ''),
        token_out:        isBuy ? (meta?.token1 ?? '') : (meta?.token0 ?? ''),
        token_in_symbol:  isBuy ? (meta?.token0Symbol ?? '???') : (meta?.token1Symbol ?? '???'),
        token_out_symbol: isBuy ? (meta?.token1Symbol ?? '???') : (meta?.token0Symbol ?? '???'),
        amount_in:        (isBuy ? swap.amount0In  : swap.amount1In).toString(),
        amount_out:       (isBuy ? swap.amount1Out : swap.amount0Out).toString(),
        trader_address:   swap.trader,
        block_number:     swap.blockNumber,
        timestamp:        new Date(swap.blockTimestamp * 1000).toISOString(),
      }
    })

    // Insert in batches of 100 with per-batch deduplication
    console.log(`  Inserting ${rows.length.toLocaleString()} unique swaps into Supabase...`)
    let inserted = 0
    let errors   = 0

    for (let i = 0; i < rows.length; i += 100) {
      const batch = deduplicateBatch(rows.slice(i, i + 100))
      const { error } = await supabase
        .from('dex_swaps')
        .upsert(batch, { onConflict: 'tx_hash,pair_address' })
      if (!error) {
        inserted += batch.length
        totalSwapsInserted += batch.length
      } else {
        errors++
        if (errors <= 3) console.warn(`  ⚠  Insert error batch ${i}:`, error.message)
      }
    }

    console.log(`  Inserted: ${inserted.toLocaleString()} swaps (${errors} batch errors)`)

    // Update trading_pairs with recalculated volume stats
    console.log('  Updating trading_pairs table...')
    const now       = Math.floor(Date.now() / 1000)
    const oneDayAgo = now - 86400
    const sevenDaysAgo = now - 604800

    for (const addr of activePairs) {
      const meta = pairMeta[addr]
      if (!meta) continue
      const pSwaps    = uniqueSwaps.filter((s: any) => s.pairAddress === addr)
      const recent24h = pSwaps.filter((s: any) => s.blockTimestamp >= oneDayAgo)
      const recent7d  = pSwaps.filter((s: any) => s.blockTimestamp >= sevenDaysAgo)

      const vol24h = recent24h.reduce((sum: number, s: any) =>
        sum + Math.min(Number(s.amount0In > 0n ? s.amount0In : s.amount0Out) / 1e18, 1e9), 0)
      const vol7d  = recent7d.reduce((sum: number, s: any) =>
        sum + Math.min(Number(s.amount0In > 0n ? s.amount0In : s.amount0Out) / 1e18, 1e9), 0)
      const latest = pSwaps.sort((a: any, b: any) => b.blockTimestamp - a.blockTimestamp)[0]

      const { error } = await supabase.from('trading_pairs').upsert({
        pair_address:    addr,
        dex_name:        dexName,
        token0_address:  meta.token0,
        token1_address:  meta.token1,
        token0_symbol:   meta.token0Symbol,
        token1_symbol:   meta.token1Symbol,
        volume_24h:      Math.round(vol24h).toString(),
        volume_7d:       Math.round(vol7d).toString(),
        trade_count_24h: recent24h.length,
        last_trade_at:   latest ? new Date(latest.blockTimestamp * 1000).toISOString() : null,
        updated_at:      new Date().toISOString(),
      }, { onConflict: 'pair_address' })

      if (!error) totalPairsUpdated++
    }

    console.log(`  ✅  ${dexName} complete`)
  }

  console.log('\n══════════════════════════════════════════════════')
  console.log('  ✅  Backfill Complete!')
  console.log(`  Swaps inserted:  ${totalSwapsInserted.toLocaleString()}`)
  console.log(`  Pairs updated:   ${totalPairsUpdated.toLocaleString()}`)
  console.log('══════════════════════════════════════════════════\n')
}

main().catch(err => {
  console.error('\n❌  Fatal error:', err.message ?? err)
  process.exit(1)
})
