// ─── VeChain PostgreSQL Database Layer ────────────────────────────────────────
//
// This replaces the previous in-memory Map/array store.
// All data is now persisted to Supabase (PostgreSQL) so it survives
// server restarts, deploys, and scales across multiple instances.
//
// The same interface (addBlock, addTransaction, getMetrics24h etc.) is
// preserved so data-collector.ts and API routes need minimal changes.
//
// 🔒 SECURITY: Uses server-side admin client to bypass RLS for data collection

import { supabaseAdmin } from './db-admin'
import type { DbBlock, DbTransaction } from './db'

// ─── Types (kept identical to old interface) ──────────────────────────────────

export interface StoredBlock {
  number: number
  id: string
  timestamp: number   // Unix seconds
  gasUsed: number
  gasLimit: number
  transactionCount: number
  signer: string
}

export interface StoredTransaction {
  id: string
  blockNumber: number
  timestamp: number   // Unix seconds
  value: bigint
  from: string
  to: string
  gasUsed: number
}

export interface NetworkMetrics {
  totalVolumeVET: number
  averageBlockTime: number
  totalTransactions: number
  uniqueAddresses: Set<string>
  timestamp: number
}

// ─── VeChainDatabase class ────────────────────────────────────────────────────

class VeChainDatabase {
  private static instance: VeChainDatabase

  private constructor() {}

  static getInstance(): VeChainDatabase {
    if (!VeChainDatabase.instance) {
      VeChainDatabase.instance = new VeChainDatabase()
    }
    return VeChainDatabase.instance
  }

  // ── Write: add a block ──────────────────────────────────────────────────────
  async addBlock(block: StoredBlock): Promise<void> {
    const row: DbBlock = {
      block_number:       block.number,
      block_id:           block.id,
      timestamp:          new Date(block.timestamp * 1000).toISOString(),
      transactions_count: block.transactionCount,
      gas_used:           block.gasUsed,
      gas_limit:          block.gasLimit,
      total_score:        0,
      signer:             block.signer,
    }

    const { error } = await supabaseAdmin
      .from('blocks')
      .upsert(row, { onConflict: 'block_number' })

    if (error) {
      // Only log every 100th block to avoid spam
      if (block.number % 100 === 0) {
        console.error('[db] addBlock error:', error.message)
      }
    }
  }

  // ── Write: add a transaction ────────────────────────────────────────────────
  async addTransaction(tx: StoredTransaction): Promise<void> {
    const row: DbTransaction = {
      tx_hash:      tx.id,
      block_number: tx.blockNumber,
      from_address: tx.from,
      to_address:   tx.to,
      value:        tx.value.toString(),
      vtho_used:    tx.gasUsed.toString(),
      timestamp:    new Date(tx.timestamp * 1000).toISOString(),
      tx_type:      'transfer',
      status:       'success',
    }

    const { error } = await supabaseAdmin
      .from('transactions')
      .upsert(row, { onConflict: 'tx_hash' })

    if (error && !error.message.includes('duplicate')) {
      console.error('[db] addTransaction error:', error.message)
    }
  }

  // ── Read: latest block ──────────────────────────────────────────────────────
  async getLatestBlock(): Promise<StoredBlock | null> {
    const { data, error } = await supabaseAdmin
      .from('blocks')
      .select('*')
      .order('block_number', { ascending: false })
      .limit(1)
      .single()

    if (error || !data) return null
    return this.rowToBlock(data as DbBlock)
  }

  // ── Read: recent blocks ─────────────────────────────────────────────────────
  async getRecentBlocks(limit: number = 10): Promise<StoredBlock[]> {
    const { data, error } = await supabaseAdmin
      .from('blocks')
      .select('*')
      .order('block_number', { ascending: false })
      .limit(limit)

    if (error || !data) return []
    return (data as DbBlock[]).map(this.rowToBlock)
  }

  // ── Read: recent transactions ───────────────────────────────────────────────
  async getRecentTransactions(limit: number = 20): Promise<StoredTransaction[]> {
    const { data, error } = await supabaseAdmin
      .from('transactions')
      .select('*')
      .order('timestamp', { ascending: false })
      .limit(limit)

    if (error || !data) return []
    return (data as DbTransaction[]).map(this.rowToTransaction)
  }

  // ── Read: blocks in time range ──────────────────────────────────────────────
  async getBlocksInRange(startTime: number, endTime: number): Promise<StoredBlock[]> {
    const { data, error } = await supabaseAdmin
      .from('blocks')
      .select('*')
      .gte('timestamp', new Date(startTime * 1000).toISOString())
      .lte('timestamp', new Date(endTime * 1000).toISOString())
      .order('timestamp', { ascending: true })

    if (error || !data) return []
    return (data as DbBlock[]).map(this.rowToBlock)
  }

  // ── Read: transactions in time range ────────────────────────────────────────
  async getTransactionsInRange(startTime: number, endTime: number): Promise<StoredTransaction[]> {
    const { data, error } = await supabaseAdmin
      .from('transactions')
      .select('*')
      .gte('timestamp', new Date(startTime * 1000).toISOString())
      .lte('timestamp', new Date(endTime * 1000).toISOString())

    if (error || !data) return []
    return (data as DbTransaction[]).map(this.rowToTransaction)
  }

  // ── Read: 24h network metrics ───────────────────────────────────────────────
  async getMetrics24h(): Promise<NetworkMetrics> {
    const now = Math.floor(Date.now() / 1000)
    const oneDayAgo = now - 86400

    try {
      const [blocks, transactions] = await Promise.all([
        this.getBlocksInRange(oneDayAgo, now),
        this.getTransactionsInRange(oneDayAgo, now),
      ])

      // Total VET volume
      let totalVolumeVET = 0
      const uniqueAddresses = new Set<string>()

      for (const tx of transactions) {
        totalVolumeVET += Number(tx.value) / 1e18
        uniqueAddresses.add(tx.from)
        uniqueAddresses.add(tx.to)
      }

      // Average block time
      let averageBlockTime = 10
      if (blocks.length >= 2) {
        const sorted = [...blocks].sort((a, b) => a.timestamp - b.timestamp)
        const timeDiff = sorted[sorted.length - 1].timestamp - sorted[0].timestamp
        averageBlockTime = timeDiff / (blocks.length - 1)
      }

      return {
        totalVolumeVET,
        averageBlockTime,
        totalTransactions: transactions.length,
        uniqueAddresses,
        timestamp: now,
      }
    } catch (error) {
      // Return empty metrics if database query fails
      console.warn('[database] getMetrics24h failed, returning empty metrics:', error instanceof Error ? error.message : error)
      return {
        totalVolumeVET: 0,
        averageBlockTime: 10,
        totalTransactions: 0,
        uniqueAddresses: new Set<string>(),
        timestamp: now,
      }
    }
  }

  // ── Read: DB stats ──────────────────────────────────────────────────────────
  async getStats(): Promise<object> {
    const now = Math.floor(Date.now() / 1000)
    const oneDayAgo = now - 86400

    const [blocksTotal, txTotal, blocks24h, tx24h, oldestBlock, latestBlock] = await Promise.all([
      supabaseAdmin.from('blocks').select('block_number', { count: 'exact', head: true }),
      supabaseAdmin.from('transactions').select('tx_hash', { count: 'exact', head: true }),
      supabaseAdmin.from('blocks').select('block_number', { count: 'exact', head: true })
        .gte('timestamp', new Date(oneDayAgo * 1000).toISOString()),
      supabaseAdmin.from('transactions').select('tx_hash', { count: 'exact', head: true })
        .gte('timestamp', new Date(oneDayAgo * 1000).toISOString()),
      supabaseAdmin.from('blocks').select('timestamp').order('block_number', { ascending: true }).limit(1).single(),
      supabaseAdmin.from('blocks').select('timestamp').order('block_number', { ascending: false }).limit(1).single(),
    ])

    return {
      totalBlocks:          blocksTotal.count ?? 0,
      totalTransactions:    txTotal.count ?? 0,
      blocksLast24h:        blocks24h.count ?? 0,
      transactionsLast24h:  tx24h.count ?? 0,
      oldestBlockTime:      oldestBlock.data ? Math.floor(new Date(oldestBlock.data.timestamp).getTime() / 1000) : undefined,
      latestBlockTime:      latestBlock.data ? Math.floor(new Date(latestBlock.data.timestamp).getTime() / 1000) : undefined,
    }
  }

  // ── Sync wrappers (for backward compat with data-collector.ts) ─────────────
  // data-collector calls these synchronously — we make them fire-and-forget

  addBlockSync(block: StoredBlock): void {
    this.addBlock(block).catch(err =>
      console.error('[db] addBlockSync error:', err)
    )
  }

  addTransactionSync(tx: StoredTransaction): void {
    this.addTransaction(tx).catch(err =>
      console.error('[db] addTransactionSync error:', err)
    )
  }

  // ── Row converters ──────────────────────────────────────────────────────────

  private rowToBlock(row: DbBlock): StoredBlock {
    return {
      number:           row.block_number,
      id:               row.block_id,
      timestamp:        Math.floor(new Date(row.timestamp).getTime() / 1000),
      gasUsed:          row.gas_used,
      gasLimit:         row.gas_limit,
      transactionCount: row.transactions_count,
      signer:           row.signer,
    }
  }

  private rowToTransaction(row: DbTransaction): StoredTransaction {
    return {
      id:          row.tx_hash,
      blockNumber: row.block_number,
      timestamp:   Math.floor(new Date(row.timestamp).getTime() / 1000),
      value:       BigInt(row.value ?? '0'),
      from:        row.from_address,
      to:          row.to_address,
      gasUsed:     Number(row.vtho_used ?? 0),
    }
  }
}

// ─── Singleton export ─────────────────────────────────────────────────────────
export const db = VeChainDatabase.getInstance()
