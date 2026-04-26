import axios from 'axios'
import { NODE_URL } from './config'

const api = axios.create({
  baseURL: NODE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  },
})

// Add response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    console.error('API Error:', error.message)
    return Promise.reject(error)
  }
)

export interface Block {
  number: number
  id: string
  size: number
  parentID: string
  timestamp: number
  gasLimit: number
  beneficiary: string
  gasUsed: number
  totalScore: number
  txsRoot: string
  stateRoot: string
  receiptsRoot: string
  signer: string
  isTrunk: boolean
  transactions: string[]
}

export interface Transaction {
  id: string
  chainTag: number
  blockRef: string
  expiration: number
  clauses: Clause[]
  gasPriceCoef: number
  gas: number
  origin: string
  delegator: string | null
  nonce: string
  dependsOn: string | null
  size: number
  meta: TransactionMeta
}

export interface Clause {
  to: string
  value: string
  data: string
}

export interface TransactionMeta {
  blockID: string
  blockNumber: number
  blockTimestamp: number
}

export interface Account {
  balance: string
  energy: string
  hasCode: boolean
}

export interface Transfer {
  sender: string
  recipient: string
  amount: string
  meta: {
    blockID: string
    blockNumber: number
    blockTimestamp: number
    txID: string
    txOrigin: string
  }
}

export interface PaginatedRecentTransactions {
  transactions: Transaction[]
  nextOffset: number
  hasMore: boolean
}

// Fetch latest block
export async function getLatestBlock(): Promise<Block> {
  const response = await api.get('/blocks/best')
  return response.data
}

// Fetch block by ID or number
export async function getBlock(revision: string | number): Promise<Block> {
  const response = await api.get(`/blocks/${revision}`)
  return response.data
}

// Fetch transaction by ID
export async function getTransaction(id: string): Promise<Transaction> {
  const response = await api.get(`/transactions/${id}`)
  return response.data
}

// Fetch account info
export async function getAccount(address: string): Promise<Account> {
  const response = await api.get(`/accounts/${address}`)
  return response.data
}

// Fetch recent transfers
export async function getTransfers(options?: {
  offset?: number
  limit?: number
  range?: { unit: 'block' | 'time'; from: number; to: number }
}): Promise<Transfer[]> {
  try {
    const body: Record<string, unknown> = {
      options: {
        offset: options?.offset || 0,
        limit: options?.limit || 20,
      },
      order: 'desc',
    }
    if (options?.range) {
      body.range = options.range
    }
    const response = await api.post('/logs/transfer', body)
    return response.data || []
  } catch (error) {
    console.error('Error fetching transfers:', error)
    return []
  }
}

export async function getTransfersByWallet(address: string, limit: number = 20): Promise<Transfer[]> {
  try {
    const response = await api.post('/logs/transfer', {
      criteriaSet: [
        { sender: address },
        { recipient: address },
      ],
      options: {
        offset: 0,
        limit,
      },
      order: 'desc',
    })
    return response.data || []
  } catch (error) {
    console.error('Error fetching wallet transfers:', error)
    return []
  }
}

export async function getTransfersByWalletPaginated(
  address: string,
  options?: { offset?: number; limit?: number }
): Promise<Transfer[]> {
  try {
    const response = await api.post('/logs/transfer', {
      criteriaSet: [
        { sender: address },
        { recipient: address },
      ],
      options: {
        offset: options?.offset || 0,
        limit: options?.limit || 20,
      },
      order: 'desc',
    })
    return response.data || []
  } catch (error) {
    console.error('Error fetching paginated wallet transfers:', error)
    return []
  }
}

// Fetch multiple blocks (for history)
export async function getBlocks(count: number = 10): Promise<Block[]> {
  try {
    const latest = await getLatestBlock()
    const blocks: Block[] = [latest]
    
    const promises = []
    for (let i = 1; i < count; i++) {
      promises.push(
        getBlock(latest.number - i).catch(error => {
          console.error(`Error fetching block ${latest.number - i}:`, error)
          return null
        })
      )
    }
    
    const results = await Promise.all(promises)
    blocks.push(...results.filter(b => b !== null) as Block[])
    
    return blocks
  } catch (error) {
    console.error('Error in getBlocks:', error)
    return []
  }
}

// Get transactions from recent blocks
export async function getRecentTransactions(limit: number = 20): Promise<Transaction[]> {
  try {
    const blocks = await getBlocks(5)
    const txIds: string[] = []
    
    blocks.forEach(block => {
      txIds.push(...block.transactions.slice(0, Math.ceil(limit / 5)))
    })
    
    const transactions: Transaction[] = []
    const uniqueTxIds = Array.from(new Set(txIds)).slice(0, limit)
    
    for (const txId of uniqueTxIds) {
      try {
        const tx = await getTransaction(txId)
        transactions.push(tx)
      } catch (error) {
        console.error(`Error fetching transaction ${txId}:`, error)
      }
    }
    
    return transactions
  } catch (error) {
    console.error('Error in getRecentTransactions:', error)
    return []
  }
}

export async function getRecentTransactionsPage(options?: {
  offset?: number
  limit?: number
}): Promise<PaginatedRecentTransactions> {
  const offset = options?.offset || 0
  const limit = options?.limit || 20
  const transferPageSize = Math.max(limit * 3, 30)

  try {
    const transfers = await getTransfers({ offset, limit: transferPageSize })
    if (transfers.length === 0) {
      return {
        transactions: [],
        nextOffset: offset + transferPageSize,
        hasMore: false,
      }
    }

    const uniqueTxIds: string[] = []
    const seen = new Set<string>()
    for (const transfer of transfers) {
      const txId = transfer.meta.txID
      if (!seen.has(txId)) {
        seen.add(txId)
        uniqueTxIds.push(txId)
      }
      if (uniqueTxIds.length >= limit) break
    }

    const txResults = await Promise.all(
      uniqueTxIds.map(async (txId) => {
        try {
          return await getTransaction(txId)
        } catch (error) {
          console.error(`Error fetching transaction ${txId}:`, error)
          return null
        }
      })
    )

    const transactions = txResults.filter((tx): tx is Transaction => tx !== null)

    return {
      transactions,
      nextOffset: offset + transferPageSize,
      hasMore: transfers.length === transferPageSize,
    }
  } catch (error) {
    console.error('Error in getRecentTransactionsPage:', error)
    return {
      transactions: [],
      nextOffset: offset + transferPageSize,
      hasMore: false,
    }
  }
}

// Calculate network stats
export async function getNetworkStats() {
  try {
    const latest = await getLatestBlock()
    const previousBlock = await getBlock(latest.number - 1)
    
    const blockTime = (latest.timestamp - previousBlock.timestamp) / 1000
    
    return {
      latestBlock: latest.number,
      blockTime: blockTime.toFixed(1),
      gasUsed: latest.gasUsed,
      gasLimit: latest.gasLimit,
      transactions: latest.transactions.length,
      timestamp: latest.timestamp,
    }
  } catch (error) {
    console.error('Error fetching network stats:', error)
    throw error
  }
}

export default api
