'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { ArrowLeft, Clock, Database, Zap, FileText, ExternalLink, Copy, Check } from 'lucide-react'
import { formatDate, formatVETWithDecimals, formatTimeAgo } from '@/lib/utils'

interface BlockTransaction {
  id: string
  hash: string
  sender: string
  destination: string
  senderFull: string
  destinationFull: string
  value: string
  gas: number
  size: number
}

interface BlockData {
  number: number
  id: string
  timestamp: number
  gasLimit: number
  gasUsed: number
  totalScore: number
  size: number
  parentID: string
  beneficiary: string
  beneficiaryFormatted: string
  signer: string
  signerFormatted: string
  isTrunk: boolean
  txsRoot: string
  stateRoot: string
  receiptsRoot: string
  transactionCount: number
  transactions: BlockTransaction[]
}

export default function BlockDetailPage() {
  const params = useParams()
  const router = useRouter()
  const blockId = params.id as string

  const [block, setBlock] = useState<BlockData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [copiedField, setCopiedField] = useState<string | null>(null)

  useEffect(() => {
    async function fetchBlockData() {
      try {
        setLoading(true)
        const response = await fetch(`/api/blocks/${blockId}`)
        const result = await response.json()

        if (!response.ok || !result.success) {
          throw new Error(result.message || 'Failed to fetch block')
        }

        setBlock(result.data)
      } catch (err) {
        console.error('Error fetching block:', err)
        setError(err instanceof Error ? err.message : 'Failed to load block')
      } finally {
        setLoading(false)
      }
    }

    if (blockId) {
      fetchBlockData()
    }
  }, [blockId])

  const copyToClipboard = async (text: string, field: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedField(field)
      setTimeout(() => setCopiedField(null), 2000)
    } catch (err) {
      console.error('Failed to copy:', err)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-primary-900 p-8">
        <div className="max-w-7xl mx-auto">
          <div className="animate-pulse space-y-6">
            <div className="h-8 bg-gray-700 rounded w-1/4"></div>
            <div className="h-64 bg-gray-700 rounded"></div>
            <div className="h-96 bg-gray-700 rounded"></div>
          </div>
        </div>
      </div>
    )
  }

  if (error || !block) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-primary-900 p-8">
        <div className="max-w-7xl mx-auto">
          <button
            onClick={() => router.back()}
            className="flex items-center space-x-2 text-primary-400 hover:text-primary-300 mb-6"
          >
            <ArrowLeft size={20} />
            <span>Back</span>
          </button>
          <div className="gradient-border rounded-xl p-12 text-center">
            <FileText size={64} className="mx-auto text-gray-600 mb-4" />
            <h2 className="text-2xl font-bold text-white mb-2">Block Not Found</h2>
            <p className="text-gray-400">{error || 'The requested block could not be found.'}</p>
          </div>
        </div>
      </div>
    )
  }

  const gasUsedPercentage = ((block.gasUsed / block.gasLimit) * 100).toFixed(2)

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-primary-900 p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <button
          onClick={() => router.back()}
          className="flex items-center space-x-2 text-primary-400 hover:text-primary-300 mb-6 transition"
        >
          <ArrowLeft size={20} />
          <span>Back to Dashboard</span>
        </button>

        <div className="mb-6">
          <h1 className="text-4xl font-bold text-white mb-2">Block #{block.number}</h1>
          <p className="text-gray-400">{formatDate(block.timestamp)}</p>
        </div>

        {/* Block Overview */}
        <div className="gradient-border rounded-xl p-6 mb-6">
          <h2 className="text-2xl font-bold text-white mb-6">Block Overview</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Transactions */}
            <div className="bg-gray-900/50 rounded-lg p-4">
              <div className="flex items-center space-x-2 text-gray-400 mb-2">
                <FileText size={16} />
                <span className="text-sm">Transactions</span>
              </div>
              <p className="text-2xl font-bold text-white">{block.transactionCount}</p>
            </div>

            {/* Gas Used */}
            <div className="bg-gray-900/50 rounded-lg p-4">
              <div className="flex items-center space-x-2 text-gray-400 mb-2">
                <Zap size={16} />
                <span className="text-sm">Gas Used</span>
              </div>
              <p className="text-2xl font-bold text-white">{gasUsedPercentage}%</p>
              <p className="text-xs text-gray-500 mt-1">
                {block.gasUsed.toLocaleString()} / {block.gasLimit.toLocaleString()}
              </p>
            </div>

            {/* Block Size */}
            <div className="bg-gray-900/50 rounded-lg p-4">
              <div className="flex items-center space-x-2 text-gray-400 mb-2">
                <Database size={16} />
                <span className="text-sm">Size</span>
              </div>
              <p className="text-2xl font-bold text-white">{(block.size / 1024).toFixed(2)} KB</p>
            </div>

            {/* Time */}
            <div className="bg-gray-900/50 rounded-lg p-4">
              <div className="flex items-center space-x-2 text-gray-400 mb-2">
                <Clock size={16} />
                <span className="text-sm">Time</span>
              </div>
              <p className="text-2xl font-bold text-white">{formatTimeAgo(block.timestamp)}</p>
            </div>
          </div>
        </div>

        {/* Block Details */}
        <div className="gradient-border rounded-xl p-6 mb-6">
          <h2 className="text-2xl font-bold text-white mb-6">Block Details</h2>

          <div className="space-y-4">
            {/* Block ID */}
            <div className="flex items-center justify-between py-3 border-b border-gray-800">
              <span className="text-gray-400">Block ID:</span>
              <div className="flex items-center space-x-2">
                <span className="text-white font-mono text-sm">{block.id.slice(0, 20)}...{block.id.slice(-10)}</span>
                <button
                  onClick={() => copyToClipboard(block.id, 'blockId')}
                  className="text-primary-400 hover:text-primary-300 transition"
                >
                  {copiedField === 'blockId' ? <Check size={16} /> : <Copy size={16} />}
                </button>
              </div>
            </div>

            {/* Parent ID */}
            <div className="flex items-center justify-between py-3 border-b border-gray-800">
              <span className="text-gray-400">Parent ID:</span>
              <div className="flex items-center space-x-2">
                <span className="text-white font-mono text-sm">{block.parentID.slice(0, 20)}...{block.parentID.slice(-10)}</span>
                <button
                  onClick={() => copyToClipboard(block.parentID, 'parentId')}
                  className="text-primary-400 hover:text-primary-300 transition"
                >
                  {copiedField === 'parentId' ? <Check size={16} /> : <Copy size={16} />}
                </button>
              </div>
            </div>

            {/* Beneficiary */}
            <div className="flex items-center justify-between py-3 border-b border-gray-800">
              <span className="text-gray-400">Beneficiary:</span>
              <div className="flex items-center space-x-2">
                <span className="text-white font-mono">{block.beneficiaryFormatted}</span>
                <button
                  onClick={() => copyToClipboard(block.beneficiary, 'beneficiary')}
                  className="text-primary-400 hover:text-primary-300 transition"
                >
                  {copiedField === 'beneficiary' ? <Check size={16} /> : <Copy size={16} />}
                </button>
              </div>
            </div>

            {/* Signer */}
            <div className="flex items-center justify-between py-3 border-b border-gray-800">
              <span className="text-gray-400">Signer:</span>
              <div className="flex items-center space-x-2">
                <span className="text-white font-mono">{block.signerFormatted}</span>
                <button
                  onClick={() => copyToClipboard(block.signer, 'signer')}
                  className="text-primary-400 hover:text-primary-300 transition"
                >
                  {copiedField === 'signer' ? <Check size={16} /> : <Copy size={16} />}
                </button>
              </div>
            </div>

            {/* Total Score */}
            <div className="flex items-center justify-between py-3 border-b border-gray-800">
              <span className="text-gray-400">Total Score:</span>
              <span className="text-white">{block.totalScore.toLocaleString()}</span>
            </div>

            {/* Is Trunk */}
            <div className="flex items-center justify-between py-3 border-b border-gray-800">
              <span className="text-gray-400">Is Trunk:</span>
              <span className={`px-3 py-1 rounded text-sm ${block.isTrunk ? 'bg-green-500/20 text-green-400' : 'bg-gray-500/20 text-gray-400'}`}>
                {block.isTrunk ? 'Yes' : 'No'}
              </span>
            </div>
          </div>
        </div>

        {/* Transactions List */}
        <div className="gradient-border rounded-xl p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-white">Transactions ({block.transactionCount})</h2>
          </div>

          {block.transactions.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <p>No transactions in this block.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {block.transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="bg-gray-900/50 border border-gray-800 rounded-lg p-4 hover:border-primary-500 transition-all"
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center space-x-3">
                      <span className="text-primary-400 font-mono text-sm">
                        {tx.id.slice(0, 16)}...{tx.id.slice(-8)}
                      </span>
                      <a
                        href={`https://explore.vechain.org/transactions/${tx.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-gray-500 hover:text-primary-400 transition"
                      >
                        <ExternalLink size={14} />
                      </a>
                    </div>
                    <span className="text-xs text-gray-500">Gas: {tx.gas.toLocaleString()}</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                    <div>
                      <p className="text-gray-500 text-xs mb-1">From</p>
                      <p className="text-white font-mono">{tx.sender}</p>
                    </div>
                    <div>
                      <p className="text-gray-500 text-xs mb-1">To</p>
                      <p className="text-white font-mono">{tx.destination}</p>
                    </div>
                    <div>
                      <p className="text-gray-500 text-xs mb-1">Value</p>
                      <p className="text-white font-semibold">{formatVETWithDecimals(tx.value)} VET</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
