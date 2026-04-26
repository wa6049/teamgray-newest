'use client'

import { useEffect, useState } from 'react'
import { X, Copy, Check, ExternalLink, Zap, Database, Clock, Hash } from 'lucide-react'
import { formatVETWithDecimals, formatDate, formatTimeAgo } from '@/lib/utils'

interface TransactionDetail {
  id: string
  hash: string
  sender: string
  destination: string
  senderFull: string
  destinationFull: string
  value: string
  gas: number
  gasPriceCoef: number
  size: number
  nonce: string
  blockNumber: number
  blockTimestamp: number
  blockID: string
  clauses: Array<{
    to: string
    value: string
    data: string
  }>
  chainTag: number
  delegator: string | null
  dependsOn: string | null
}

interface TransactionDetailModalProps {
  transactionId: string
  isOpen: boolean
  onClose: () => void
}

export default function TransactionDetailModal({
  transactionId,
  isOpen,
  onClose,
}: TransactionDetailModalProps) {
  const [transaction, setTransaction] = useState<TransactionDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copiedField, setCopiedField] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen || !transactionId) return

    async function fetchTransaction() {
      try {
        setLoading(true)
        setError(null)

        // Note: You'll need to create this API endpoint or fetch from vechain-api directly
        const response = await fetch(`/api/transactions/${transactionId}`)
        const result = await response.json()

        if (!response.ok || !result.success) {
          throw new Error(result.message || 'Failed to fetch transaction')
        }

        setTransaction(result.data)
      } catch (err) {
        console.error('Error fetching transaction:', err)
        setError(err instanceof Error ? err.message : 'Failed to load transaction')
      } finally {
        setLoading(false)
      }
    }

    fetchTransaction()
  }, [transactionId, isOpen])

  const copyToClipboard = async (text: string, field: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedField(field)
      setTimeout(() => setCopiedField(null), 2000)
    } catch (err) {
      console.error('Failed to copy:', err)
    }
  }

  // Close modal on ESC key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }

    if (isOpen) {
      document.addEventListener('keydown', handleEscape)
      document.body.style.overflow = 'hidden'
    }

    return () => {
      document.removeEventListener('keydown', handleEscape)
      document.body.style.overflow = 'unset'
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/80 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative bg-gray-900 border-2 border-primary-500 rounded-xl max-w-4xl w-full max-h-[90vh] overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-800">
          <div>
            <h2 className="text-2xl font-bold text-white">Transaction Details</h2>
            <p className="text-sm text-gray-400 mt-1 font-mono">
              {transactionId.slice(0, 16)}...{transactionId.slice(-16)}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white transition p-2 hover:bg-gray-800 rounded-lg"
          >
            <X size={24} />
          </button>
        </div>

        {/* Content */}
        <div className="overflow-y-auto max-h-[calc(90vh-100px)] p-6">
          {loading && (
            <div className="space-y-4">
              <div className="animate-pulse h-20 bg-gray-800 rounded"></div>
              <div className="animate-pulse h-20 bg-gray-800 rounded"></div>
              <div className="animate-pulse h-20 bg-gray-800 rounded"></div>
            </div>
          )}

          {error && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
              <p className="text-red-400">{error}</p>
            </div>
          )}

          {transaction && !loading && !error && (
            <div className="space-y-6">
              {/* Overview Cards */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-gray-800/50 rounded-lg p-4">
                  <div className="flex items-center space-x-2 text-gray-400 mb-2">
                    <Zap size={16} />
                    <span className="text-xs">Gas</span>
                  </div>
                  <p className="text-xl font-bold text-white">{transaction.gas.toLocaleString()}</p>
                </div>

                <div className="bg-gray-800/50 rounded-lg p-4">
                  <div className="flex items-center space-x-2 text-gray-400 mb-2">
                    <Database size={16} />
                    <span className="text-xs">Size</span>
                  </div>
                  <p className="text-xl font-bold text-white">{transaction.size} B</p>
                </div>

                <div className="bg-gray-800/50 rounded-lg p-4">
                  <div className="flex items-center space-x-2 text-gray-400 mb-2">
                    <Clock size={16} />
                    <span className="text-xs">Time</span>
                  </div>
                  <p className="text-xl font-bold text-white">{formatTimeAgo(transaction.blockTimestamp)}</p>
                </div>

                <div className="bg-gray-800/50 rounded-lg p-4">
                  <div className="flex items-center space-x-2 text-gray-400 mb-2">
                    <Hash size={16} />
                    <span className="text-xs">Block</span>
                  </div>
                  <p className="text-xl font-bold text-white">#{transaction.blockNumber}</p>
                </div>
              </div>

              {/* Transaction Details */}
              <div className="bg-gray-800/30 rounded-lg p-6 space-y-4">
                <h3 className="text-lg font-bold text-white mb-4">Transaction Information</h3>

                {/* Transaction ID */}
                <div className="flex items-start justify-between py-3 border-b border-gray-700">
                  <span className="text-gray-400 text-sm">Transaction ID:</span>
                  <div className="flex items-center space-x-2">
                    <span className="text-white font-mono text-sm break-all max-w-md text-right">
                      {transaction.id}
                    </span>
                    <button
                      onClick={() => copyToClipboard(transaction.id, 'txId')}
                      className="text-primary-400 hover:text-primary-300 transition flex-shrink-0"
                    >
                      {copiedField === 'txId' ? <Check size={16} /> : <Copy size={16} />}
                    </button>
                  </div>
                </div>

                {/* Sender */}
                <div className="flex items-start justify-between py-3 border-b border-gray-700">
                  <span className="text-gray-400 text-sm">From:</span>
                  <div className="flex items-center space-x-2">
                    <span className="text-white font-mono text-sm">{transaction.sender}</span>
                    <button
                      onClick={() => copyToClipboard(transaction.senderFull, 'sender')}
                      className="text-primary-400 hover:text-primary-300 transition"
                    >
                      {copiedField === 'sender' ? <Check size={16} /> : <Copy size={16} />}
                    </button>
                  </div>
                </div>

                {/* Destination */}
                <div className="flex items-start justify-between py-3 border-b border-gray-700">
                  <span className="text-gray-400 text-sm">To:</span>
                  <div className="flex items-center space-x-2">
                    <span className="text-white font-mono text-sm">{transaction.destination}</span>
                    <button
                      onClick={() => copyToClipboard(transaction.destinationFull, 'destination')}
                      className="text-primary-400 hover:text-primary-300 transition"
                    >
                      {copiedField === 'destination' ? <Check size={16} /> : <Copy size={16} />}
                    </button>
                  </div>
                </div>

                {/* Value */}
                <div className="flex items-start justify-between py-3 border-b border-gray-700">
                  <span className="text-gray-400 text-sm">Value:</span>
                  <span className="text-white font-bold">{formatVETWithDecimals(transaction.value)} VET</span>
                </div>

                {/* Timestamp */}
                <div className="flex items-start justify-between py-3 border-b border-gray-700">
                  <span className="text-gray-400 text-sm">Timestamp:</span>
                  <span className="text-white text-sm">{formatDate(transaction.blockTimestamp)}</span>
                </div>

                {/* Gas Price Coefficient */}
                <div className="flex items-start justify-between py-3 border-b border-gray-700">
                  <span className="text-gray-400 text-sm">Gas Price Coef:</span>
                  <span className="text-white">{transaction.gasPriceCoef}</span>
                </div>

                {/* Nonce */}
                <div className="flex items-start justify-between py-3 border-b border-gray-700">
                  <span className="text-gray-400 text-sm">Nonce:</span>
                  <span className="text-white font-mono text-sm">{transaction.nonce}</span>
                </div>

                {/* Chain Tag */}
                <div className="flex items-start justify-between py-3 border-b border-gray-700">
                  <span className="text-gray-400 text-sm">Chain Tag:</span>
                  <span className="text-white">{transaction.chainTag}</span>
                </div>

                {/* Delegator */}
                {transaction.delegator && (
                  <div className="flex items-start justify-between py-3 border-b border-gray-700">
                    <span className="text-gray-400 text-sm">Delegator:</span>
                    <span className="text-white font-mono text-sm">{transaction.delegator}</span>
                  </div>
                )}

                {/* Depends On */}
                {transaction.dependsOn && (
                  <div className="flex items-start justify-between py-3 border-b border-gray-700">
                    <span className="text-gray-400 text-sm">Depends On:</span>
                    <span className="text-white font-mono text-sm">{transaction.dependsOn}</span>
                  </div>
                )}
              </div>

              {/* Clauses */}
              {transaction.clauses.length > 0 && (
                <div className="bg-gray-800/30 rounded-lg p-6">
                  <h3 className="text-lg font-bold text-white mb-4">Clauses ({transaction.clauses.length})</h3>
                  <div className="space-y-4">
                    {transaction.clauses.map((clause, index) => (
                      <div key={index} className="bg-gray-900/50 rounded-lg p-4 border border-gray-700">
                        <p className="text-xs text-gray-500 mb-3">Clause #{index + 1}</p>
                        <div className="space-y-2">
                          <div>
                            <span className="text-gray-400 text-xs">To:</span>
                            <p className="text-white font-mono text-sm">{clause.to}</p>
                          </div>
                          <div>
                            <span className="text-gray-400 text-xs">Value:</span>
                            <p className="text-white font-bold">{formatVETWithDecimals(clause.value)} VET</p>
                          </div>
                          <div>
                            <span className="text-gray-400 text-xs">Data:</span>
                            <p className="text-white font-mono text-sm break-all">{clause.data || '0x'}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* External Link */}
              <div className="flex justify-center pt-4">
                <a
                  href={`https://explore.vechain.org/transactions/${transaction.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center space-x-2 text-primary-400 hover:text-primary-300 transition"
                >
                  <ExternalLink size={16} />
                  <span>View on VeChain Explorer</span>
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
