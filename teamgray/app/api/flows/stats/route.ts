import { NextResponse } from 'next/server'
import { getTransfers, Transfer } from '@/lib/vechain-api'

const VET_DIVISOR = BigInt('1000000000000000000') // 1e18

function weiToVET(amount: string): number {
  try {
    const bigAmount = BigInt(amount)
    // Do division in two steps to avoid precision issues
    const whole = bigAmount / VET_DIVISOR
    return Number(whole)
  } catch {
    return 0
  }
}

function formatVolumeVET(vet: number): string {
  if (vet >= 1_000_000) return `${(vet / 1_000_000).toFixed(1)}M VET`
  if (vet >= 1_000) return `${(vet / 1_000).toFixed(1)}K VET`
  return `${Math.round(vet)} VET`
}

function applyValueFilter(transfers: Transfer[], filter: string): Transfer[] {
  if (filter === 'all') return transfers
  return transfers.filter(t => {
    const vet = weiToVET(t.amount)
    if (filter === 'large') return vet > 10000
    if (filter === 'medium') return vet >= 1000 && vet <= 10000
    if (filter === 'small') return vet < 1000
    return true
  })
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const rawFilter = searchParams.get('valueFilter') || 'all'
  const validFilters = ['all', 'large', 'medium', 'small']
  const valueFilter = validFilters.includes(rawFilter) ? rawFilter : 'all'

  try {
    // Fetch 150 transfers in 3 parallel batches for better coverage
    const [batch1, batch2, batch3] = await Promise.all([
      getTransfers({ offset: 0, limit: 50 }),
      getTransfers({ offset: 50, limit: 50 }),
      getTransfers({ offset: 100, limit: 50 }),
    ])

    const allTransfers = [...batch1, ...batch2, ...batch3]
    const transfers = applyValueFilter(allTransfers, valueFilter)

    // Aggregate flow pairs (sender → recipient)
    const flowMap = new Map<string, {
      from: string
      to: string
      count: number
      volumeVET: number
    }>()

    // Per-address stats
    const addressMap = new Map<string, {
      address: string
      sentCount: number
      receivedCount: number
      totalVolumeVET: number
    }>()

    let totalVolumeVET = 0

    for (const transfer of transfers) {
      const vet = weiToVET(transfer.amount)
      totalVolumeVET += vet

      // Aggregate flow pair
      const key = `${transfer.sender}→${transfer.recipient}`
      const existing = flowMap.get(key)
      if (existing) {
        existing.count++
        existing.volumeVET += vet
      } else {
        flowMap.set(key, {
          from: transfer.sender,
          to: transfer.recipient,
          count: 1,
          volumeVET: vet,
        })
      }

      // Sender stats
      const sender = addressMap.get(transfer.sender) ?? {
        address: transfer.sender,
        sentCount: 0,
        receivedCount: 0,
        totalVolumeVET: 0,
      }
      sender.sentCount++
      sender.totalVolumeVET += vet
      addressMap.set(transfer.sender, sender)

      // Recipient stats
      const recipient = addressMap.get(transfer.recipient) ?? {
        address: transfer.recipient,
        sentCount: 0,
        receivedCount: 0,
        totalVolumeVET: 0,
      }
      recipient.receivedCount++
      recipient.totalVolumeVET += vet
      addressMap.set(transfer.recipient, recipient)
    }

    // Top 5 flows sorted by count, then by volume
    const topFlows = Array.from(flowMap.values())
      .sort((a, b) => b.count - a.count || b.volumeVET - a.volumeVET)
      .slice(0, 5)
      .map(f => ({
        from: f.from,
        to: f.to,
        count: f.count,
        volume: formatVolumeVET(f.volumeVET),
      }))

    // Top 5 senders sorted by total volume
    const sortedAddresses = Array.from(addressMap.values())
      .sort((a, b) => b.totalVolumeVET - a.totalVolumeVET)

    const topSenders = sortedAddresses.slice(0, 5).map(a => ({
      address: a.address,
      count: a.sentCount + a.receivedCount,
      volume: formatVolumeVET(a.totalVolumeVET),
    }))

    // Top 8 addresses for NetworkGraph nodes
    const topNodes = sortedAddresses.slice(0, 8).map(a => ({
      address: a.address,
      volume: a.totalVolumeVET,
      txCount: a.sentCount + a.receivedCount,
    }))

    // Edges: flows between the top 8 nodes only
    const topNodeSet = new Set(topNodes.map(n => n.address))
    const topEdges = Array.from(flowMap.values())
      .filter(f => topNodeSet.has(f.from) && topNodeSet.has(f.to))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12)
      .map(f => ({ from: f.from, to: f.to, weight: f.count }))

    // Summary stats
    const avgFlowSize = transfers.length > 0 ? totalVolumeVET / transfers.length : 0

    return NextResponse.json({
      topFlows,
      topSenders,
      stats: {
        totalFlows: transfers.length,
        avgFlowSize: formatVolumeVET(avgFlowSize),
        uniqueAddresses: addressMap.size,
      },
      nodes: topNodes,
      edges: topEdges,
    })
  } catch (error) {
    console.error('Error fetching flow stats:', error)
    return NextResponse.json(
      { error: 'Failed to fetch flow stats' },
      { status: 500 }
    )
  }
}
