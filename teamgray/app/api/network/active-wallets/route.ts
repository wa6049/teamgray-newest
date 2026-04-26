import { NextResponse } from 'next/server'
import { db } from '@/lib/database'
import { getTransfers } from '@/lib/vechain-api'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const now = Math.floor(Date.now() / 1000)
    const oneHourAgo = now - 3600
    const twoHoursAgo = now - 7200

    // Fetch this hour's transactions
    const currentTx = await db.getTransactionsInRange(oneHourAgo, now)
    
    // If we successfully got DB data
    if (currentTx && currentTx.length > 0) {
      const walletActivity = new Map<string, number>()

      currentTx.forEach(tx => {
        if (tx.from) walletActivity.set(tx.from, (walletActivity.get(tx.from) || 0) + 1)
        if (tx.to) walletActivity.set(tx.to, (walletActivity.get(tx.to) || 0) + 1)
      })

      const totalCount = walletActivity.size

      const topWallets = Array.from(walletActivity.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([address, txCount]) => ({ address, txCount }))

      // Fetch previous hour
      const prevTx = await db.getTransactionsInRange(twoHoursAgo, oneHourAgo)
      const prevWalletActivity = new Set<string>()
      prevTx.forEach(tx => {
        if (tx.from) prevWalletActivity.add(tx.from)
        if (tx.to) prevWalletActivity.add(tx.to)
      })
      
      const prevCount = prevWalletActivity.size
      let percentageChange = 0
      if (prevCount > 0) {
        percentageChange = ((totalCount - prevCount) / prevCount) * 100
      }

      return NextResponse.json({
        success: true,
        data: {
          totalCount,
          topWallets,
          percentageChange,
          timestamp: Date.now(),
          transfersAnalyzed: currentTx.length,
          source: 'database'
        }
      })
    }

    // Fallback exactly as before if DB is empty
    const transfers = await getTransfers({ limit: 256 })
    const walletActivity = new Map<string, number>()
    
    transfers.forEach(transfer => {
      if (transfer.sender) walletActivity.set(transfer.sender, (walletActivity.get(transfer.sender) || 0) + 1)
      if (transfer.recipient) walletActivity.set(transfer.recipient, (walletActivity.get(transfer.recipient) || 0) + 1)
    })

    const totalCount = walletActivity.size
    const topWallets = Array.from(walletActivity.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([address, txCount]) => ({ address, txCount }))

    return NextResponse.json({
      success: true,
      data: {
        totalCount,
        topWallets,
        percentageChange: 0,
        timestamp: Date.now(),
        transfersAnalyzed: transfers.length,
        source: 'blockchain-fallback'
      }
    })

  } catch (error) {
    console.error('[API Active Wallets] Error:', error)
    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 })
  }
}
