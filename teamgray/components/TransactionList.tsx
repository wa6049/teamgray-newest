'use client'

import { Clock, ExternalLink } from 'lucide-react'
import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { getRecentTransactions, Transaction as VechainTx } from '@/lib/vechain-api'
import { formatAddress, formatVETWithDecimals, formatTimeAgo, getTransactionSize } from '@/lib/utils'
import { TransactionSizeType } from './TransactionSizeFilter'
import { useVechainBlockSubscription } from '@/lib/VechainBlockSubscription'
import TransactionDetailModal from './TransactionDetailModal'

interface Transaction {
  hash: string
  fullHash: string
  from: string
  to: string
  value: string
  time: string
  block: number
  size: 'nano' | 'small' | 'mid' | 'large'
}

interface TransactionListProps {
  sizeFilter?: TransactionSizeType
}

export default function TransactionList({ sizeFilter = 'all' }: TransactionListProps) {
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [selectedTx, setSelectedTx] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null)

 const isFetchingRef = useRef(false)
  const fetchTransactions = useCallback(async () => {
  if (isFetchingRef.current) return
  isFetchingRef.current = true

  setLoading(true)
  try {
    const txs = await getRecentTransactions(10)

      const formattedTxs: Transaction[] = txs.map((tx: VechainTx) => {
        const clause = tx.clauses[0]
        const value = clause?.value || '0x0'

        return {
          hash: formatAddress(tx.id, 10, 6),
          fullHash: tx.id,
          from: formatAddress(tx.origin),
          to: formatAddress(clause?.to || '0x0000000000000000000000000000000000000000'),
          value: `${formatVETWithDecimals(value)} VET`,
          time: formatTimeAgo(tx.meta.blockTimestamp),
          block: tx.meta.blockNumber,
          size: getTransactionSize(value),
        }
      })

      setTransactions(formattedTxs)
    } catch (error) {
      console.error('Error fetching transactions:', error)
      // Real-data-only behavior: show nothing if the live fetch fails
      setTransactions([])
    } finally {
      setLoading(false)
      isFetchingRef.current = false
    }
  }, [])

  // Initial fetch once on mount
  useEffect(() => {
    fetchTransactions()
  }, [fetchTransactions])

  // WebSocket trigger: refresh when a new block arrives
  useVechainBlockSubscription({
    onBlock: () => {
      fetchTransactions()
    },
  })

  // Filter transactions based on selected size
  const filteredTransactions = useMemo(() => {
    if (sizeFilter === 'all') {
      return transactions
    }
    return transactions.filter(tx => tx.size === sizeFilter)
  }, [transactions, sizeFilter])

  const getSizeColor = (size: string) => {
    switch(size) {
      case 'nano': return 'text-blue-400'
      case 'small': return 'text-green-400'
      case 'mid': return 'text-yellow-400'
      case 'large': return 'text-primary-400'
      default: return 'text-gray-400'
    }
  }

  const getSizeBadgeColor = (size: string) => {
    switch(size) {
      case 'nano': return 'bg-blue-500/20 text-blue-400 border-blue-500/30'
      case 'small': return 'bg-green-500/20 text-green-400 border-green-500/30'
      case 'mid': return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30'
      case 'large': return 'bg-primary-500/20 text-primary-400 border-primary-500/30'
      default: return 'bg-gray-500/20 text-gray-400 border-gray-500/30'
    }
  }

  return (
    <div className="gradient-border rounded-xl p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-2xl font-bold text-white">Latest Transactions Block</h2>
          {sizeFilter !== 'all' && (
            <p className="text-sm text-gray-400 mt-1">
              Showing <span className={getSizeColor(sizeFilter)}>{sizeFilter}</span> transactions only
            </p>
          )}
        </div>
        <div className="flex items-center space-x-3">
          {loading && <div className="animate-pulse text-primary-500 text-sm">Loading...</div>}
          <div className="text-gray-400 text-sm">
            {filteredTransactions.length} of {transactions.length}
          </div>
          <Clock className="text-primary-500" size={24} />
        </div>
      </div>

      <div className="space-y-3">
        {filteredTransactions.length === 0 && !loading ? (
          <div className="text-center py-8 text-gray-500">
            <p>No {sizeFilter} transactions found in the current block.</p>
            <p className="text-sm mt-2">Try selecting a different filter or wait for new transactions.</p>
          </div>
        ) : (
          filteredTransactions.map((tx) => (
            <div
              key={tx.hash}
              onClick={() => {
                setSelectedTx(tx.hash)
                setSelectedTxId(tx.fullHash)
                setModalOpen(true)
              }}
              className={`bg-gray-900/50 border border-gray-800 rounded-lg p-4 hover:border-primary-500 transition-all cursor-pointer ${
                selectedTx === tx.hash ? 'border-primary-500 bg-gray-900' : ''
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center space-x-3">
                  <span className="text-primary-400 font-mono text-sm">{tx.hash}</span>
                  <ExternalLink size={14} className="text-gray-500" />
                </div>
                <span className={`text-xs font-semibold px-2 py-1 rounded border ${getSizeBadgeColor(tx.size)} uppercase`}>
                  {tx.size}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-4 text-sm">
                <div>
                  <p className="text-gray-500 text-xs mb-1">From</p>
                  <p className="text-white font-mono">{tx.from}</p>
                </div>
                <div>
                  <p className="text-gray-500 text-xs mb-1">To</p>
                  <p className="text-white font-mono">{tx.to}</p>
                </div>
                <div>
                  <p className="text-gray-500 text-xs mb-1">Value</p>
                  <p className="text-white font-semibold">{tx.value}</p>
                </div>
              </div>

              <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-800">
                <span className="text-gray-500 text-xs">Block #{tx.block}</span>
                <span className="text-gray-500 text-xs">{tx.time}</span>
              </div>
            </div>
          ))
        )}
      </div>

      <p className="text-center text-gray-500 text-sm mt-4 italic">
        Individual transaction is interactive (clickable)
      </p>

      {/* Transaction Detail Modal */}
      {selectedTxId && (
        <TransactionDetailModal
          transactionId={selectedTxId}
          isOpen={modalOpen}
          onClose={() => {
            setModalOpen(false)
            setSelectedTxId(null)
            setSelectedTx(null)
          }}
        />
      )}
    </div>
  )
}
