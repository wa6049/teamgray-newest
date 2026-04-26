// Helper function to generate a proper Ethereum-style address (42 chars: 0x + 40 hex)
function generateRandomAddress(): string {
  let address = '0x'
  for (let i = 0; i < 40; i++) {
    address += Math.floor(Math.random() * 16).toString(16)
  }
  return address
}

// Helper function to generate a proper transaction hash (66 chars: 0x + 64 hex)
function generateRandomHash(): string {
  let hash = '0x'
  for (let i = 0; i < 64; i++) {
    hash += Math.floor(Math.random() * 16).toString(16)
  }
  return hash
}

// Mock data generator for development/fallback
export function generateMockTransactions(count: number = 10) {
  const transactions = []
  const now = Math.floor(Date.now() / 1000)

  for (let i = 0; i < count; i++) {
    const blockNumber = 18500000 + Math.floor(Math.random() * 1000)
    const value = Math.random() * 10000

    transactions.push({
      id: generateRandomHash(),
      chainTag: 74,
      blockRef: '0x' + blockNumber.toString(16),
      expiration: 720,
      clauses: [
        {
          to: generateRandomAddress(),
          value: `0x${Math.floor(value * 1e18).toString(16)}`,
          data: '0x',
        },
      ],
      gasPriceCoef: 0,
      gas: 21000 + Math.floor(Math.random() * 10000),
      origin: generateRandomAddress(),
      delegator: null,
      nonce: `0x${Math.random().toString(16).slice(2, 18)}`,
      dependsOn: null,
      size: 130 + Math.floor(Math.random() * 100),
      meta: {
        blockID: generateRandomHash(),
        blockNumber,
        blockTimestamp: now - i * 10 - Math.floor(Math.random() * 60),
      },
    })
  }

  return transactions
}

export function generateMockBlock() {
  const now = Math.floor(Date.now() / 1000)
  const blockNumber = 18500000 + Math.floor(Math.random() * 1000)

  return {
    number: blockNumber,
    id: generateRandomHash(),
    size: 1000 + Math.floor(Math.random() * 5000),
    parentID: generateRandomHash(),
    timestamp: now,
    gasLimit: 30000000,
    beneficiary: generateRandomAddress(),
    gasUsed: 1000000 + Math.floor(Math.random() * 10000000),
    totalScore: blockNumber * 1000,
    txsRoot: generateRandomHash(),
    stateRoot: generateRandomHash(),
    receiptsRoot: generateRandomHash(),
    signer: generateRandomAddress(),
    isTrunk: true,
    transactions: Array(5 + Math.floor(Math.random() * 10))
      .fill(0)
      .map(() => generateRandomHash()),
  }
}

export function generateMockTransfers(count: number = 20) {
  const transfers = []
  const now = Math.floor(Date.now() / 1000)

  for (let i = 0; i < count; i++) {
    const amount = Math.random() * 100000
    transfers.push({
      sender: generateRandomAddress(),
      recipient: generateRandomAddress(),
      amount: `0x${Math.floor(amount * 1e18).toString(16)}`,
      meta: {
        blockID: generateRandomHash(),
        blockNumber: 18500000 + Math.floor(Math.random() * 1000),
        blockTimestamp: now - i * 10 - Math.floor(Math.random() * 60),
        txID: generateRandomHash(),
        txOrigin: generateRandomAddress(),
      },
    })
  }

  return transfers
}
