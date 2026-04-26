'use client'

import { useState, useEffect, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { Search, Clock, ArrowRight, Download } from 'lucide-react'
import {
  getRecentTransactionsPage,
  getTransfersByWalletPaginated,
  Transaction as VechainTx,
} from '@/lib/vechain-api'
import { formatAddress, formatVETWithDecimals, formatTimeAgo, isValidAddress, isValidTxHash } from '@/lib/utils'

interface SearchHistory {
  query: string
  type: 'transaction' | 'wallet' | 'block'
  timestamp: number
}

function SearchPageInner() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const addressFromUrl = searchParams.get('address')

  const [searchQuery, setSearchQuery] = useState('')
  const [searchError, setSearchError] = useState('')

  // Transaction results
  const [transactions, setTransactions] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(true)
  const [recentOffset, setRecentOffset] = useState(0)
  const [walletOffset, setWalletOffset] = useState(0)
  const PAGE_SIZE = 20

  const getTxKey = (tx: any) => tx.txId || tx.id

  const dedupeByTxKey = (list: any[]) => {
    const seen = new Set<string>()
    return list.filter((tx) => {
      const key = getTxKey(tx)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  }

  // Search history
  const [searchHistory, setSearchHistory] = useState<SearchHistory[]>([])
  const [showHistory, setShowHistory] = useState(false)

  // Load search history from localStorage
  useEffect(() => {
    const history = localStorage.getItem('vechain_search_history')
    if (history) {
      try {
        setSearchHistory(JSON.parse(history))
      } catch (e) {
        console.error('Failed to load search history:', e)
      }
    }
  }, [])

  // Save to search history
  const saveToHistory = (query: string, type: 'transaction' | 'wallet' | 'block') => {
    const newHistory = [
      { query, type, timestamp: Date.now() },
      ...searchHistory.filter(h => h.query !== query).slice(0, 9)
    ]
    setSearchHistory(newHistory)
    localStorage.setItem('vechain_search_history', JSON.stringify(newHistory))
  }

  // Auto-fill search if wallet address is in URL
  useEffect(() => {
    if (addressFromUrl) {
      setSearchQuery(addressFromUrl)
      setTransactions([])
      setWalletOffset(0)
      setHasMore(true)
      loadWalletTransactions(addressFromUrl, true)
    } else {
      setTransactions([])
      setRecentOffset(0)
      setHasMore(true)
      loadRecentTransactions(true)
    }
  }, [addressFromUrl])

  // Load recent transactions
  const loadRecentTransactions = async (isInitial: boolean) => {
    if (isInitial) {
      setLoading(true)
    } else {
      setLoadingMore(true)
    }

    try {
      const { transactions: txs, nextOffset, hasMore: pageHasMore } = await getRecentTransactionsPage({
        offset: isInitial ? 0 : recentOffset,
        limit: PAGE_SIZE,
      })

      const formattedTxs = txs.map((tx: VechainTx) => {
        const clause = tx.clauses[0]
        const value = clause?.value || '0x0'
        return {
          id: tx.id,
          type: 'transaction',
          from: tx.origin,
          to: clause?.to || '0x0000000000000000000000000000000000000000',
          value: formatVETWithDecimals(value),
          time: formatTimeAgo(tx.meta.blockTimestamp),
          timestamp: tx.meta.blockTimestamp,
          block: tx.meta.blockNumber,
          status: 'success',
        }
      })

      if (isInitial) {
        setTransactions(dedupeByTxKey(formattedTxs))
      } else {
        setTransactions((prev) => dedupeByTxKey([...prev, ...formattedTxs]))
      }

      setRecentOffset(nextOffset)
      setHasMore(pageHasMore && formattedTxs.length > 0)
    } catch (error) {
      console.error('Error loading transactions:', error)
      setHasMore(false)
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }

  // Load wallet transactions
  const loadWalletTransactions = async (address: string, isInitial: boolean) => {
    if (isInitial) {
      setLoading(true)
    } else {
      setLoadingMore(true)
    }

    try {
      const offset = isInitial ? 0 : walletOffset
      const transfers = await getTransfersByWalletPaginated(address, {
        offset,
        limit: PAGE_SIZE,
      })

      const formattedTxs = transfers.map((transfer, index) => ({
        id: `${transfer.meta.txID}-${offset + index}`,
        txId: transfer.meta.txID,
        type: 'transaction',
        from: transfer.sender,
        to: transfer.recipient,
        value: formatVETWithDecimals(transfer.amount),
        time: formatTimeAgo(transfer.meta.blockTimestamp),
        timestamp: transfer.meta.blockTimestamp,
        block: transfer.meta.blockNumber,
        status: 'success',
      }))

      if (isInitial) {
        setTransactions(dedupeByTxKey(formattedTxs))
      } else {
        setTransactions((prev) => dedupeByTxKey([...prev, ...formattedTxs]))
      }

      setWalletOffset(offset + PAGE_SIZE)
      setHasMore(transfers.length === PAGE_SIZE)
    } catch (error) {
      console.error('Error loading wallet transactions:', error)
      setHasMore(false)
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }

  // Handle Load More
  const handleLoadMore = () => {
    if (addressFromUrl) {
      loadWalletTransactions(addressFromUrl, false)
    } else {
      loadRecentTransactions(false)
    }
  }

  // Auto-detect search type
  const detectSearchType = (query: string): 'transaction' | 'wallet' | 'block' | null => {
    const trimmed = query.trim()

    if (isValidTxHash(trimmed)) return 'transaction'
    if (isValidAddress(trimmed)) return 'wallet'

    const blockNum = parseInt(trimmed)
    if (!isNaN(blockNum) && blockNum > 0 && trimmed === blockNum.toString()) {
      return 'block'
    }

    return null
  }

  // Handle search
  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setSearchError('')

    const trimmed = searchQuery.trim()

    // Empty search - show all recent
    if (!trimmed) {
      router.push('/search')
      return
    }

    // Detect type
    const type = detectSearchType(trimmed)

    if (!type) {
      setSearchError('Invalid format. Enter a transaction hash (66 chars), wallet address (42 chars), or block number.')
      return
    }

    // Navigate based on type
    if (type === 'transaction') {
      saveToHistory(trimmed, 'transaction')
      router.push(`/transactions/${trimmed}`)
    } else if (type === 'wallet') {
      saveToHistory(trimmed, 'wallet')
      router.push(`/search?address=${trimmed}`)
    } else if (type === 'block') {
      const blockNum = parseInt(trimmed)
      saveToHistory(trimmed, 'block')
      router.push(`/blocks/${blockNum}`)
    }
  }

  // Select from history
  const selectFromHistory = (historyItem: SearchHistory) => {
    setSearchQuery(historyItem.query)
    setShowHistory(false)
    setTimeout(() => {
      document.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    }, 100)
  }

  // Clear filter
  const clearFilter = () => {
    setSearchQuery('')
    router.push('/search')
  }

  // Export to CSV
  const exportToCSV = () => {
    const uniqueTransactions = dedupeByTxKey(transactions)

    if (uniqueTransactions.length === 0) {
      alert('No transactions to export')
      return
    }

    // CSV Header
    const headers = ['Transaction Hash', 'From Address', 'To Address', 'Value (VET)', 'Block Number', 'Timestamp', 'Time']

    // CSV Rows
    const rows = uniqueTransactions.map(tx => [
      tx.txId || tx.id,
      tx.from,
      tx.to,
      tx.value.replace(' VET', ''),
      tx.block,
      new Date(tx.timestamp * 1000).toISOString(),
      tx.time
    ])

    // Combine header and rows
    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n')

    // Create blob and download
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)

    link.setAttribute('href', url)
    link.setAttribute('download', `vechain_transactions_${Date.now()}.csv`)
    link.style.visibility = 'hidden'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center space-x-3">
            <Search className="text-primary-500" size={32} />
            <h1 className="text-4xl font-bold text-white">
              {addressFromUrl ? 'Address Transactions' : 'Recent Transactions'}
            </h1>
          </div>
          {/* Export Button */}
          {transactions.length > 0 && !loading && (
            <button
              onClick={exportToCSV}
              className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition-colors"
              title={`Export ${transactions.length} transactions to CSV`}
            >
              <Download size={18} />
              Export to CSV
              <span className="bg-green-700 px-2 py-0.5 rounded-full text-xs">
                {transactions.length}
              </span>
            </button>
          )}
        </div>
        <p className="text-gray-400">
          {addressFromUrl
            ? `Showing all transactions for ${formatAddress(addressFromUrl, 10, 8)}`
            : 'Search for transactions, addresses, or blocks on VeChain'
          }
        </p>
      </div>

      {/* Wallet Filter Badge */}
      {addressFromUrl && (
        <div className="mb-6 p-4 bg-primary-900/20 border border-primary-500/30 rounded-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-400 mb-1">Filtering by address:</p>
              <p className="text-primary-400 font-mono text-lg">{addressFromUrl}</p>
            </div>
            <button
              onClick={clearFilter}
              className="px-4 py-2 bg-gray-800 text-gray-300 rounded-lg text-sm hover:bg-gray-700 transition-colors"
            >
              Clear Filter
            </button>
          </div>
        </div>
      )}

      {/* Search Bar */}
      <div className="gradient-border rounded-xl p-6 mb-8">
        <form onSubmit={handleSearch} className="space-y-4">
          <div className="relative">
            <input
              type="text"
              placeholder="Search by transaction hash, address, or block number..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setSearchError('')
              }}
              onFocus={() => setShowHistory(true)}
              onBlur={() => setTimeout(() => setShowHistory(false), 200)}
              className="w-full bg-gray-900 border border-gray-800 rounded-lg px-6 py-4 pl-12 text-white placeholder-gray-500 focus:outline-none focus:border-primary-500 transition-colors text-lg"
            />
            <Search className="absolute left-4 top-4 text-gray-500" size={24} />

            {/* Search History Dropdown */}
            {showHistory && searchHistory.length > 0 && (
              <div className="absolute z-10 w-full mt-2 bg-gray-900 border border-gray-800 rounded-lg shadow-xl max-h-60 overflow-y-auto">
                <div className="p-2">
                  <div className="flex items-center justify-between px-3 py-2 text-xs text-gray-500 uppercase">
                    <span className="flex items-center gap-1">
                      <Clock size={12} />
                      Recent Searches
                    </span>
                    <button
                      onClick={() => {
                        setSearchHistory([])
                        localStorage.removeItem('vechain_search_history')
                      }}
                      className="text-gray-500 hover:text-red-400 transition-colors"
                      type="button"
                    >
                      Clear
                    </button>
                  </div>
                  {searchHistory.map((item, idx) => (
                    <button
                      key={idx}
                      onClick={() => selectFromHistory(item)}
                      className="w-full text-left px-3 py-2 hover:bg-gray-800 rounded transition-colors flex items-center justify-between group"
                      type="button"
                    >
                      <span className="font-mono text-sm text-gray-300 truncate">
                        {item.query}
                      </span>
                      <span className="text-xs text-gray-500 capitalize ml-2 flex-shrink-0">
                        {item.type}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Error Message */}
          {searchError && (
            <div className="text-red-400 text-sm bg-red-900/20 border border-red-500/30 rounded px-4 py-2">
              {searchError}
            </div>
          )}
        </form>
      </div>

      {/* Transactions List */}
      <div className="space-y-4">
        {loading ? (
          <div className="gradient-border rounded-xl p-12 text-center">
            <div className="flex flex-col items-center space-y-4">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500"></div>
              <p className="text-gray-400">Loading transactions...</p>
            </div>
          </div>
        ) : transactions.length === 0 ? (
          <div className="gradient-border rounded-xl p-12 text-center">
            <p className="text-gray-400 text-lg">No transactions found</p>
          </div>
        ) : (
          <>
            {transactions.map((tx) => (
              <div
                key={tx.id}
                onClick={() => router.push(`/transactions/${tx.txId || tx.id}`)}
                className="gradient-border rounded-xl p-6 hover:border-primary-500 transition-all cursor-pointer hover-lift"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center space-x-3">
                    <div className="bg-primary-900/30 p-2 rounded-lg">
                      <ArrowRight className="text-primary-400" size={20} />
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Transaction</p>
                      <p className="text-primary-400 font-mono text-sm">
                        {formatAddress(tx.txId || tx.id, 12, 8)}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-gray-500 mb-1">Block</p>
                    <p className="text-white font-semibold">#{tx.block.toLocaleString()}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-gray-800">
                  <div>
                    <p className="text-gray-500 text-xs mb-1">From</p>
                    <p className="text-white font-mono text-sm">{formatAddress(tx.from)}</p>
                  </div>
                  <div>
                    <p className="text-gray-500 text-xs mb-1">To</p>
                    <p className="text-white font-mono text-sm">{formatAddress(tx.to)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-gray-500 text-xs mb-1">Value</p>
                    <p className="text-green-400 font-semibold">{tx.value} VET</p>
                    <p className="text-gray-500 text-xs mt-1">{tx.time}</p>
                  </div>
                </div>
              </div>
            ))}

            {/* Load More Button */}
            {hasMore && (
              <div className="flex justify-center pt-6">
                <button
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                  className="px-8 py-3 bg-primary-600 text-white rounded-lg font-medium hover:bg-primary-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loadingMore ? (
                    <span className="flex items-center gap-2">
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                      Loading...
                    </span>
                  ) : (
                    `Load More Transactions`
                  )}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export default function SearchPage() {
  return (
    <Suspense fallback={
      <div className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="animate-pulse space-y-6">
          <div className="h-10 w-64 bg-gray-800 rounded" />
          <div className="h-20 bg-gray-800 rounded-xl" />
          <div className="space-y-4">
            {[...Array(5)].map((_, i) => <div key={i} className="h-32 bg-gray-800 rounded-xl" />)}
          </div>
        </div>
      </div>
    }>
      <SearchPageInner />
    </Suspense>
  )
}
