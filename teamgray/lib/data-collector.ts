// Background data collection service for VeChain network
// Continuously fetches blocks and transactions to populate the database
// Now writes to Supabase (PostgreSQL) instead of in-memory store

import { getLatestBlock, getBlock, getTransaction, Block } from './vechain-api'
import { db, StoredBlock, StoredTransaction } from './database'
import { HAS_SERVICE_ROLE_KEY } from './runtime-config'

class DataCollector {
  private static instance: DataCollector
  private isRunning = false
  private collectionInterval: ReturnType<typeof setInterval> | null = null
  private lastProcessedBlock: number = 0

  private readonly COLLECTION_INTERVAL = 10000  // 10 seconds
  private readonly BACKFILL_BLOCKS     = 60480  // ~7 days of blocks (10s block time)

  private constructor() {}

  static getInstance(): DataCollector {
    if (!DataCollector.instance) {
      DataCollector.instance = new DataCollector()
    }
    return DataCollector.instance
  }

  async start(): Promise<void> {
    if (!HAS_SERVICE_ROLE_KEY) {
      this.isRunning = false
      return
    }

    if (this.isRunning) {
      if (process.env.NODE_ENV === 'development') console.log('Data collector already running')
      return
    }

    this.isRunning = true
    if (process.env.NODE_ENV === 'development') console.log('Starting data collector...')

    await this.backfillData()

    this.collectionInterval = setInterval(async () => {
      await this.collectLatestData()
    }, this.COLLECTION_INTERVAL)

    if (process.env.NODE_ENV === 'development') console.log('Data collector started successfully')
  }

  stop(): void {
    if (this.collectionInterval) {
      clearInterval(this.collectionInterval)
      this.collectionInterval = null
    }
    this.isRunning = false
    if (process.env.NODE_ENV === 'development') console.log('Data collector stopped')
  }

  private async backfillData(): Promise<void> {
    try {
      if (process.env.NODE_ENV === 'development') console.log('Backfilling last 7 days of historical data...')

      const latestBlock = await getLatestBlock()

      // Check how many blocks we already have — skip expensive backfill if DB is already populated
      const stats = await db.getStats() as any
      const alreadyHave = stats.totalBlocks ?? 0

      if (alreadyHave >= this.BACKFILL_BLOCKS * 0.9) {
        if (process.env.NODE_ENV === 'development') console.log(`DB already has ${alreadyHave} blocks — skipping full backfill, resuming from latest`)
        this.lastProcessedBlock = latestBlock.number
        return
      }

      const startBlock = Math.max(0, latestBlock.number - this.BACKFILL_BLOCKS)
      const totalToProcess = latestBlock.number - startBlock

      if (process.env.NODE_ENV === 'development') console.log(`Backfilling blocks ${startBlock} → ${latestBlock.number} (${totalToProcess} blocks)`)

      const batchSize = 50  // Smaller batches to avoid rate limiting
      let processed = 0

      for (let i = startBlock; i <= latestBlock.number; i += batchSize) {
        const endBlock = Math.min(i + batchSize - 1, latestBlock.number)
        const blockPromises: Promise<void>[] = []

        for (let blockNum = i; blockNum <= endBlock; blockNum++) {
          blockPromises.push(this.processBlock(blockNum))
        }

        await Promise.allSettled(blockPromises)
        processed += (endBlock - i + 1)

        if (processed % 1000 === 0 && process.env.NODE_ENV === 'development') {
          const pct = ((processed / totalToProcess) * 100).toFixed(1)
          console.log(`Backfill progress: ${processed}/${totalToProcess} blocks (${pct}%)`)
        }

        // Small delay every 500 blocks to avoid hammering VeChain nodes
        if (processed % 500 === 0) {
          await new Promise(resolve => setTimeout(resolve, 1000))
        }
      }

      this.lastProcessedBlock = latestBlock.number
      if (process.env.NODE_ENV === 'development') {
        console.log(`Backfill complete. Processed ${processed} blocks`)
        const finalStats = await db.getStats()
        console.log('Database stats after backfill:', finalStats)
      }
    } catch (error) {
      console.error('Error during backfill:', error)
    }
  }

  private async collectLatestData(): Promise<void> {
    try {
      const latestBlock = await getLatestBlock()

      if (latestBlock.number > this.lastProcessedBlock) {
        const newBlocks = latestBlock.number - this.lastProcessedBlock

        if (newBlocks > 100) {
          console.warn(`Collector fell behind by ${newBlocks} blocks — catching up...`)
        }

        for (let blockNum = this.lastProcessedBlock + 1; blockNum <= latestBlock.number; blockNum++) {
          await this.processBlock(blockNum)
        }

        this.lastProcessedBlock = latestBlock.number
      }
    } catch (error) {
      console.error('Error collecting latest data:', error)
    }
  }

  private async processBlock(blockNumber: number): Promise<void> {
    try {
      const block = await getBlock(blockNumber)

      const storedBlock: StoredBlock = {
        number:           block.number,
        id:               block.id,
        timestamp:        block.timestamp,
        gasUsed:          block.gasUsed,
        gasLimit:         block.gasLimit,
        transactionCount: block.transactions.length,
        signer:           block.signer,
      }

      await db.addBlock(storedBlock)
      await this.processTransactions(block)
    } catch (error) {
      if (blockNumber % 100 === 0) {
        console.error(`Error processing block ${blockNumber}:`, error)
      }
    }
  }

  private async processTransactions(block: Block): Promise<void> {
    const txsToProcess = block.transactions.slice(0, 10)

    const txPromises = txsToProcess.map(async (txId) => {
      try {
        const tx = await getTransaction(txId)

        let totalValue = BigInt(0)
        let recipient = '0x0000000000000000000000000000000000000000'

        for (const clause of tx.clauses) {
          if (clause.value && clause.value !== '0x0') {
            totalValue += BigInt(clause.value)
            if (clause.to) {
              recipient = clause.to
            }
          }
        }

        if (totalValue > BigInt(0)) {
          const storedTx: StoredTransaction = {
            id:          tx.id,
            blockNumber: tx.meta.blockNumber,
            timestamp:   tx.meta.blockTimestamp,
            value:       totalValue,
            from:        tx.origin,
            to:          recipient,
            gasUsed:     tx.gas,
          }

          await db.addTransaction(storedTx)
        }
      } catch {
        // Silently fail for individual transactions
      }
    })

    await Promise.allSettled(txPromises)
  }

  async getStatus() {
    return {
      isRunning:          this.isRunning,
      lastProcessedBlock: this.lastProcessedBlock,
      dbStats:            await db.getStats(),
    }
  }
}

export const dataCollector = DataCollector.getInstance()

if (typeof window === 'undefined' && HAS_SERVICE_ROLE_KEY) {
  dataCollector.start().catch(console.error)
}
