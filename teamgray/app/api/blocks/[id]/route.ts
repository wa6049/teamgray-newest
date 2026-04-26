// GET /api/blocks/[id]
//
// Fetches a single block by ID or block number with all transaction details.
// Cached for 5 minutes — confirmed blocks are immutable.

import { NextRequest, NextResponse } from 'next/server'
import { getBlock, getTransaction, Transaction } from '@/lib/vechain-api'
import { getCached, TTL } from '@/lib/cache'
import { formatWalletAddress } from '@/lib/utils'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const searchParams = request.nextUrl.searchParams
  const includeTransactions = searchParams.get('includeTransactions') !== 'false'

  if (!id) {
    return NextResponse.json({ error: 'Block ID or number is required' }, { status: 400 })
  }

  try {
    const data = await getCached(
      `block:detail:${id}:${includeTransactions}`,
      TTL.BLOCK_DETAIL,
      async () => {
        const block = await getBlock(id)
        if (!block) return null

        const blockData = {
          number:           block.number,
          id:               block.id,
          timestamp:        block.timestamp,
          gasLimit:         block.gasLimit,
          gasUsed:          block.gasUsed,
          totalScore:       block.totalScore,
          size:             block.size,
          parentID:         block.parentID,
          beneficiary:      block.beneficiary,
          beneficiaryFormatted: formatWalletAddress(block.beneficiary),
          signer:           block.signer,
          signerFormatted:  formatWalletAddress(block.signer),
          isTrunk:          block.isTrunk,
          txsRoot:          block.txsRoot,
          stateRoot:        block.stateRoot,
          receiptsRoot:     block.receiptsRoot,
          transactionCount: block.transactions.length,
        }

        if (!includeTransactions) {
          return { ...blockData, transactions: block.transactions }
        }

        // Fetch full transaction details
        const txResults = await Promise.all(
          block.transactions.map(txId =>
            getTransaction(txId).catch(() => null)
          )
        )

        const formattedTransactions = (txResults.filter(Boolean) as Transaction[]).map(tx => {
          const clause = tx.clauses[0]
          const sender = tx.origin
          const destination = clause?.to || '0x0000000000000000000000000000000000000000'
          return {
            id:               tx.id,
            hash:             tx.id,
            sender:           formatWalletAddress(sender),
            destination:      formatWalletAddress(destination),
            senderFull:       sender,
            destinationFull:  destination,
            value:            clause?.value || '0x0',
            gas:              tx.gas,
            gasPriceCoef:     tx.gasPriceCoef,
            size:             tx.size,
            nonce:            tx.nonce,
            blockNumber:      tx.meta.blockNumber,
            blockTimestamp:   tx.meta.blockTimestamp,
            blockID:          tx.meta.blockID,
            clauses:          tx.clauses,
            chainTag:         tx.chainTag,
            delegator:        tx.delegator,
            dependsOn:        tx.dependsOn,
          }
        })

        return { ...blockData, transactions: formattedTransactions }
      }
    )

    if (!data) {
      return NextResponse.json({ error: 'Block not found' }, { status: 404 })
    }

    return NextResponse.json({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    console.error('[blocks/[id]] error:', error)
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to fetch block',
        message: process.env.NODE_ENV === 'development'
          ? (error instanceof Error ? error.message : 'Unknown error')
          : 'An error occurred processing your request',
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    )
  }
}
