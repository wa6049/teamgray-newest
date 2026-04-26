'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { ArrowLeft, Copy, CheckCircle, ExternalLink, Clock, Database, Zap } from 'lucide-react'
import { getTransaction, Transaction } from '@/lib/vechain-api'
import { formatAddress, formatVETWithDecimals, formatDate, formatTimeAgo } from '@/lib/utils'

export default function TransactionPage() {
  const params = useParams()
  const router = useRouter()
  const txId = params.id as string

  const [transaction, setTransaction] = useState<Transaction | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [copiedField, setCopiedField] = useState('')

  useEffect(() => {
    const fetchTransaction = async () => {
      try {
        setLoading(true)
        const tx = await getTransaction(txId)
        setTransaction(tx)
      } catch (err) {
        console.error('Error fetching transaction:', err)
        setError('Transaction not found')
      } finally {
        setLoading(false)
      }
    }

    if (txId) {
      fetchTransaction()
    }
  }, [txId])

  const copyToClipboard = async (text: string, field: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedField(field)
      setTimeout(() => setCopiedField(''), 2000)
    } catch (err) {
      console.error('Failed to copy:', err)
    }
  }

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="gradient-border rounded-xl p-12 text-center">
          <div className="flex flex-col items-center space-y-4">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500"></div>
            <p className="text-gray-400">Loading transaction details...</p>
          </div>
        </div>
      </div>
    )
  }

  if (error || !transaction) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-6xl">
        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors mb-6"
        >
          <ArrowLeft size={20} />
          Back
        </button>
        <div className="gradient-border rounded-xl p-12 text-center">
          <p className="text-red-400 text-lg">{error || 'Transaction not found'}</p>
        </div>
      </div>
    )
  }

  const totalValue = transaction.clauses.reduce((sum, clause) => {
    return sum + BigInt(clause.value || '0x0')
  }, BigInt(0))

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl">
      {/* Back Button */}
      <button
        onClick={() => router.back()}
        className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors mb-6"
      >
        <ArrowLeft size={20} />
        Back to Search
      </button>

      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center space-x-3 mb-2">
          <Database className="text-primary-500" size={32} />
          <h1 className="text-4xl font-bold text-white">Transaction Details</h1>
        </div>
        <p className="text-gray-400 font-mono">{transaction.id}</p>
      </div>

      {/* Main Info Card */}
      <div className="gradient-border rounded-xl p-6 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Transaction Hash */}
          <div>
            <p className="text-gray-500 text-sm mb-2">Transaction Hash</p>
            <div className="flex items-center gap-2">
              <p className="text-white font-mono text-sm break-all">{transaction.id}</p>
              <button
                onClick={() => copyToClipboard(transaction.id, 'txHash')}
                className="text-gray-400 hover:text-primary-400 transition-colors flex-shrink-0"
              >
                {copiedField === 'txHash' ? (
                  <CheckCircle size={16} className="text-green-400" />
                ) : (
                  <Copy size={16} />
                )}
              </button>
            </div>
          </div>

          {/* Block */}
          <div>
            <p className="text-gray-500 text-sm mb-2">Block</p>
            <button
              onClick={() => router.push(`/blocks/${transaction.meta.blockNumber}`)}
              className="text-primary-400 hover:text-primary-300 transition-colors flex items-center gap-2"
            >
              #{transaction.meta.blockNumber.toLocaleString()}
              <ExternalLink size={14} />
            </button>
          </div>

          {/* Timestamp */}
          <div>
            <p className="text-gray-500 text-sm mb-2">Timestamp</p>
            <div className="flex items-center gap-2 text-white">
              <Clock size={16} className="text-gray-500" />
              <span>{formatDate(transaction.meta.blockTimestamp)}</span>
              <span className="text-gray-500 text-sm">({formatTimeAgo(transaction.meta.blockTimestamp)})</span>
            </div>
          </div>

          {/* Total Value */}
          <div>
            <p className="text-gray-500 text-sm mb-2">Total Value</p>
            <p className="text-green-400 font-semibold text-lg">
              {formatVETWithDecimals(totalValue.toString())} VET
            </p>
          </div>

          {/* Gas Used */}
          <div>
            <p className="text-gray-500 text-sm mb-2">Gas Used</p>
            <div className="flex items-center gap-2 text-white">
              <Zap size={16} className="text-yellow-400" />
              <span>{transaction.gas.toLocaleString()}</span>
            </div>
          </div>

          {/* Origin */}
          <div>
            <p className="text-gray-500 text-sm mb-2">Origin (From)</p>
            <div className="flex items-center gap-2">
              <p className="text-white font-mono text-sm">{formatAddress(transaction.origin)}</p>
              <button
                onClick={() => copyToClipboard(transaction.origin, 'origin')}
                className="text-gray-400 hover:text-primary-400 transition-colors"
              >
                {copiedField === 'origin' ? (
                  <CheckCircle size={16} className="text-green-400" />
                ) : (
                  <Copy size={16} />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Clauses */}
      <div className="gradient-border rounded-xl p-6 mb-6">
        <h2 className="text-2xl font-bold text-white mb-4">
          Clauses ({transaction.clauses.length})
        </h2>

        <div className="space-y-4">
          {transaction.clauses.map((clause, index) => (
            <div key={index} className="bg-gray-900/50 border border-gray-800 rounded-lg p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-primary-400 font-semibold">Clause {index + 1}</h3>
                <span className="text-green-400 font-semibold">
                  {formatVETWithDecimals(clause.value || '0x0')} VET
                </span>
              </div>

              <div className="space-y-3">
                {/* To Address */}
                <div>
                  <p className="text-gray-500 text-xs mb-1">To</p>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => router.push(`/search?address=${clause.to}`)}
                      className="text-white font-mono text-sm hover:text-primary-400 transition-colors"
                    >
                      {clause.to}
                    </button>
                    <button
                      onClick={() => copyToClipboard(clause.to, `to-${index}`)}
                      className="text-gray-400 hover:text-primary-400 transition-colors"
                    >
                      {copiedField === `to-${index}` ? (
                        <CheckCircle size={14} className="text-green-400" />
                      ) : (
                        <Copy size={14} />
                      )}
                    </button>
                  </div>
                </div>

                {/* Value */}
                <div>
                  <p className="text-gray-500 text-xs mb-1">Value</p>
                  <p className="text-white font-mono text-sm">{clause.value || '0x0'}</p>
                </div>

                {/* Data */}
                {clause.data && clause.data !== '0x' && (
                  <div>
                    <p className="text-gray-500 text-xs mb-1">Data</p>
                    <div className="bg-gray-950 border border-gray-800 rounded p-3 max-h-32 overflow-y-auto">
                      <p className="text-gray-400 font-mono text-xs break-all">{clause.data}</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Additional Details */}
      <div className="gradient-border rounded-xl p-6">
        <h2 className="text-2xl font-bold text-white mb-4">Additional Details</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <p className="text-gray-500 text-sm mb-2">Block ID</p>
            <div className="flex items-center gap-2">
              <p className="text-white font-mono text-xs break-all">{transaction.meta.blockID}</p>
              <button
                onClick={() => copyToClipboard(transaction.meta.blockID, 'blockID')}
                className="text-gray-400 hover:text-primary-400 transition-colors flex-shrink-0"
              >
                {copiedField === 'blockID' ? (
                  <CheckCircle size={14} className="text-green-400" />
                ) : (
                  <Copy size={14} />
                )}
              </button>
            </div>
          </div>

          <div>
            <p className="text-gray-500 text-sm mb-2">Chain Tag</p>
            <p className="text-white font-mono">{transaction.chainTag}</p>
          </div>

          <div>
            <p className="text-gray-500 text-sm mb-2">Gas Price Coefficient</p>
            <p className="text-white font-mono">{transaction.gasPriceCoef}</p>
          </div>

          <div>
            <p className="text-gray-500 text-sm mb-2">Size</p>
            <p className="text-white">{transaction.size} bytes</p>
          </div>

          <div>
            <p className="text-gray-500 text-sm mb-2">Nonce</p>
            <p className="text-white font-mono">{transaction.nonce}</p>
          </div>

          {transaction.delegator && (
            <div>
              <p className="text-gray-500 text-sm mb-2">Delegator</p>
              <div className="flex items-center gap-2">
                <p className="text-white font-mono text-sm">{formatAddress(transaction.delegator)}</p>
                <button
                  onClick={() => copyToClipboard(transaction.delegator!, 'delegator')}
                  className="text-gray-400 hover:text-primary-400 transition-colors"
                >
                  {copiedField === 'delegator' ? (
                    <CheckCircle size={14} className="text-green-400" />
                  ) : (
                    <Copy size={14} />
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* VeChain Explorer Link */}
      <div className="mt-6 text-center">
        <a
          href={`https://explore.vechain.org/transactions/${transaction.id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 text-primary-400 hover:text-primary-300 transition-colors"
        >
          View on VeChain Explorer
          <ExternalLink size={16} />
        </a>
      </div>
    </div>
  )
}
