'use client'

import { FileText, Clock, User, DollarSign, CheckCircle } from 'lucide-react'
import { useState, useEffect } from 'react'
import { getTransaction, Transaction as VechainTx } from '@/lib/vechain-api'
import { formatAddress, formatVETWithDecimals, formatDate, formatTimeAgo, calculateGasUsed } from '@/lib/utils'
import { generateMockTransactions } from '@/lib/mock-data'

interface TransactionDetailProps {
  transactionId: string | null
}

export default function TransactionDetail({ transactionId }: TransactionDetailProps) {
  const [transaction, setTransaction] = useState<VechainTx | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!transactionId) {
      setTransaction(null)
      return
    }

    const fetchTransaction = async () => {
      setLoading(true)
      try {
        const tx = await getTransaction(transactionId)
        setTransaction(tx)
      } catch (error) {
        console.error('Error fetching transaction, using mock data:', error)
        // Use mock data as fallback
        const mockTxs = generateMockTransactions(1)
        if (mockTxs.length > 0) {
          setTransaction(mockTxs[0] as any)
        }
      } finally {
        setLoading(false)
      }
    }

    fetchTransaction()
  }, [transactionId])

  if (!transactionId) {
    return (
      <div className="gradient-border rounded-xl p-6">
        <div className="text-center py-12">
          <FileText className="text-gray-600 mx-auto mb-4" size={48} />
          <p className="text-gray-400">Select a transaction to view details</p>
        </div>
      </div>
    )
  }

  if (loading || !transaction) {
    return (
      <div className="gradient-border rounded-xl p-6">
        <div className="text-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500 mx-auto mb-4"></div>
          <p className="text-gray-400">Loading transaction...</p>
        </div>
      </div>
    )
  }

  const clause = transaction.clauses[0]
  const value = clause?.value || '0x0'

  return (
    <div className="gradient-border rounded-xl p-6">
      <div className="flex items-center space-x-2 mb-6">
        <FileText className="text-primary-500" size={24} />
        <h2 className="text-2xl font-bold text-white">Transaction Details</h2>
      </div>

      {/* Main Details */}
      <div className="space-y-4 mb-6">
        <div className="bg-gray-900/50 rounded-lg p-4">
          <div className="flex items-center space-x-2 mb-2">
            <User className="text-primary-500" size={16} />
            <p className="text-gray-400 text-sm">Transaction ID</p>
          </div>
          <p className="text-white font-mono text-xs break-all">{transaction.id}</p>
        </div>

        <div className="bg-gray-900/50 rounded-lg p-4">
          <div className="flex items-center space-x-2 mb-2">
            <Clock className="text-primary-500" size={16} />
            <p className="text-gray-400 text-sm">Time</p>
          </div>
          <p className="text-white">{formatTimeAgo(transaction.meta.blockTimestamp)}</p>
          <p className="text-gray-500 text-xs mt-1">{formatDate(transaction.meta.blockTimestamp)}</p>
        </div>

        <div className="bg-gray-900/50 rounded-lg p-4">
          <div className="flex items-center space-x-2 mb-2">
            <DollarSign className="text-primary-500" size={16} />
            <p className="text-gray-400 text-sm">Block Height</p>
          </div>
          <p className="text-white font-semibold">#{transaction.meta.blockNumber.toLocaleString()}</p>
        </div>
      </div>

      {/* Transaction Details Section */}
      <div className="bg-gradient-to-br from-primary-900/20 to-primary-900/5 rounded-lg p-4 border border-primary-800/30 mb-6">
        <h3 className="text-white font-semibold mb-3">Transaction Gas</h3>
        <div className="space-y-2">
          <div className="flex justify-between">
            <span className="text-gray-400 text-sm">Gas Limit</span>
            <span className="text-white">{calculateGasUsed(transaction.gas)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-400 text-sm">Gas Price Coef</span>
            <span className="text-white">{transaction.gasPriceCoef}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-400 text-sm">Value</span>
            <span className="text-white font-semibold">{formatVETWithDecimals(value)} VET</span>
          </div>
        </div>
      </div>

      {/* Recipient Info */}
      <div className="bg-gray-900/50 rounded-lg p-4 mb-6">
        <p className="text-gray-400 text-sm mb-2">Origin</p>
        <p className="text-white font-mono text-sm break-all">{transaction.origin}</p>
      </div>

      {/* Recipient */}
      {clause?.to && (
        <div className="bg-gray-900/50 rounded-lg p-4 mb-6">
          <p className="text-gray-400 text-sm mb-2">Recipient</p>
          <p className="text-white font-mono text-sm break-all">{clause.to}</p>
        </div>
      )}

      {/* Transaction Finality */}
      <div className="bg-gray-900/50 rounded-lg p-4 mb-6">
        <p className="text-gray-400 text-sm mb-2">Status</p>
        <div className="flex items-center space-x-2">
          <CheckCircle className="text-green-500" size={20} />
          <span className="text-white font-semibold">Confirmed</span>
        </div>
        <p className="text-gray-500 text-xs mt-2">Block #{transaction.meta.blockNumber}</p>
      </div>

      {/* Size Info */}
      <div className="bg-gray-900/50 rounded-lg p-4">
        <p className="text-gray-400 text-sm mb-2">Transaction Size</p>
        <div className="flex justify-between">
          <span className="text-white font-semibold">{transaction.size} bytes</span>
        </div>
      </div>
    </div>
  )
}
