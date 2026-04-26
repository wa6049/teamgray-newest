'use client'

import { FileText, ExternalLink } from 'lucide-react'
import { useState, useEffect } from 'react'
import { getRecentTransactions, getTransfersByWallet, Transaction as VechainTx } from '@/lib/vechain-api'
import { formatAddress, formatVETWithDecimals, formatTimeAgo } from '@/lib/utils'

interface SearchResultsProps {
  onSelectTransaction: (txId: string) => void
  walletFilter?: string
  dateFrom?: string
  dateTo?: string
}

export default function SearchResults({ onSelectTransaction, walletFilter, dateFrom, dateTo }: SearchResultsProps) {
  const [results, setResults] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchResults = async () => {
      try {
        let formattedResults: any[]

        if (walletFilter) {
          const transfers = await getTransfersByWallet(walletFilter, 50)
          formattedResults = transfers.map((transfer, index) => ({
            id: `${transfer.meta.txID}-${index}`,
            txId: transfer.meta.txID,
            type: 'transaction',
            from: transfer.sender,
            to: transfer.recipient,
            value: `${formatVETWithDecimals(transfer.amount)} VET`,
            time: formatTimeAgo(transfer.meta.blockTimestamp),
            block: transfer.meta.blockNumber,
            timestamp: transfer.meta.blockTimestamp,
            status: 'success',
          }))
        } else {
          const txs = await getRecentTransactions(50)

          formattedResults = txs.map((tx: VechainTx) => {
            const clause = tx.clauses[0]
            const value = clause?.value || '0x0'
            return {
              id: tx.id,
              type: 'transaction',
              from: tx.origin,
              to: clause?.to || '0x0000000000000000000000000000000000000000',
              value: `${formatVETWithDecimals(value)} VET`,
              time: formatTimeAgo(tx.meta.blockTimestamp),
              block: tx.meta.blockNumber,
              timestamp: tx.meta.blockTimestamp,
              status: 'success',
            }
          })
        }

        // Apply date range filter if provided
        if (dateFrom || dateTo) {
          formattedResults = formattedResults.filter((result) => {
            const resultDate = new Date(result.timestamp * 1000)
            const fromDate = dateFrom ? new Date(dateFrom) : null
            const toDate = dateTo ? new Date(dateTo) : null

            if (fromDate && resultDate < fromDate) return false
            if (toDate) {
              // Set toDate to end of day for inclusive filtering
              const endOfDay = new Date(toDate)
              endOfDay.setHours(23, 59, 59, 999)
              if (resultDate > endOfDay) return false
            }
            return true
          })
        }

        setResults(formattedResults)
        setLoading(false)
      } catch (error) {
        console.error('Error fetching search results:', error)
        setLoading(false)
      }
    }

    fetchResults()
  }, [walletFilter, dateFrom, dateTo])

  return (
    <div className="gradient-border rounded-xl p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold text-white">Search Results</h2>
        <span className="text-gray-400 text-sm">
          {loading ? 'Loading...' : `${results.length} results found`}
        </span>
      </div>

      <div className="space-y-3">
        {results.map((result) => (
          <div
            key={result.id}
            onClick={() => onSelectTransaction(result.txId || result.id)}
            className="bg-gray-900/50 border border-gray-800 rounded-lg p-5 hover:border-primary-500 transition-all cursor-pointer hover-lift"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center space-x-3">
                <FileText className="text-primary-500" size={20} />
                <span className="text-primary-400 font-mono text-sm">{formatAddress(result.id, 10, 6)}</span>
                <ExternalLink size={14} className="text-gray-500" />
              </div>
              <span className={`text-xs px-3 py-1 rounded-full ${
                result.status === 'success'
                  ? 'bg-green-900/30 text-green-400'
                  : 'bg-yellow-900/30 text-yellow-400'
              }`}>
                {result.status}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-3">
              <div>
                <p className="text-gray-500 text-xs mb-1">From</p>
                <p className="text-white font-mono text-sm">{formatAddress(result.from)}</p>
              </div>
              <div>
                <p className="text-gray-500 text-xs mb-1">To</p>
                <p className="text-white font-mono text-sm">{formatAddress(result.to)}</p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-gray-800">
              <div className="flex items-center space-x-4">
                <div>
                  <p className="text-gray-500 text-xs">Value</p>
                  <p className="text-white font-semibold text-sm">{result.value}</p>
                </div>
                <div>
                  <p className="text-gray-500 text-xs">Block</p>
                  <p className="text-white font-semibold text-sm">#{result.block}</p>
                </div>
              </div>
              <span className="text-gray-500 text-xs">{result.time}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
