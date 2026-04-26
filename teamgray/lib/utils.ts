/**
 * Format wallet address to show first 5 characters and last 4 characters
 * Example: 0x1234567890abcdef... -> 0x123...cdef
 *
 * @param address - Full wallet address (42 chars: 0x + 40 hex)
 * @param start - Number of characters from start (default: 5, includes 0x prefix so shows 0x + 3 chars)
 * @param end - Number of characters from end (default: 4)
 * @returns Formatted address string
 */
export function formatAddress(address: string, start = 5, end = 4): string {
  if (!address) return ''
  if (address.length < start + end) return address
  return `${address.slice(0, start)}...${address.slice(-end)}`
}

/**
 * Format wallet address specifically for sender/destination display
 * Uses first 5 chars (0x + 3) and last 4 chars as per project spec
 *
 * @param address - Full wallet address
 * @returns Formatted address: "0x123...cdef"
 */
export function formatWalletAddress(address: string): string {
  return formatAddress(address, 5, 4)
}

export function formatVET(wei: string): string {
  try {
    const value = BigInt(wei) / BigInt(1e18)
    return value.toLocaleString()
  } catch {
    return '0'
  }
}

export function formatVETWithDecimals(wei: string, decimals = 2): string {
  try {
    const value = Number(BigInt(wei)) / 1e18
    return value.toLocaleString(undefined, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })
  } catch {
    return '0.00'
  }
}

// Transaction size thresholds in USD equivalent
// Kiril's spec: Nano < $10, Small $10-$100, Mid $100-$1000, Large > $1000
// Using approximate VET/USD rate for conversion (adjustable)
export const TRANSACTION_SIZE_THRESHOLDS = {
  // These are in VET, assuming ~$0.03/VET (adjust as needed for current rate)
  // $10 / $0.03 ≈ 333 VET
  // $100 / $0.03 ≈ 3,333 VET
  // $1000 / $0.03 ≈ 33,333 VET
  nano: 333,      // < $10 USD equivalent
  small: 3333,    // $10-$100 USD equivalent
  mid: 33333,     // $100-$1000 USD equivalent
  // large: > $1000 USD equivalent
}

export function getTransactionSize(value: string): 'nano' | 'small' | 'mid' | 'large' {
  try {
    const vetValue = Number(BigInt(value)) / 1e18

    if (vetValue < TRANSACTION_SIZE_THRESHOLDS.nano) return 'nano'
    if (vetValue < TRANSACTION_SIZE_THRESHOLDS.small) return 'small'
    if (vetValue < TRANSACTION_SIZE_THRESHOLDS.mid) return 'mid'
    return 'large'
  } catch {
    return 'nano'
  }
}

export function getTransactionSizeLabel(size: 'nano' | 'small' | 'mid' | 'large'): string {
  switch (size) {
    case 'nano': return 'Nano (<$10)'
    case 'small': return 'Small ($10-$100)'
    case 'mid': return 'Mid ($100-$1K)'
    case 'large': return 'Large (>$1K)'
  }
}

export function formatTimeAgo(timestamp: number): string {
  const now = Date.now()
  const diff = now - timestamp * 1000
  const seconds = Math.floor(diff / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)
  
  if (days > 0) return `${days} day${days > 1 ? 's' : ''} ago`
  if (hours > 0) return `${hours} hour${hours > 1 ? 's' : ''} ago`
  if (minutes > 0) return `${minutes} min${minutes > 1 ? 's' : ''} ago`
  return `${seconds} sec${seconds > 1 ? 's' : ''} ago`
}

export function formatDate(timestamp: number): string {
  return new Date(timestamp * 1000).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZoneName: 'short',
  })
}

export function calculateGasUsed(gas: number): string {
  return gas.toLocaleString()
}

export function isValidAddress(address: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(address)
}

export function isValidTxHash(hash: string): boolean {
  return /^0x[0-9a-fA-F]{64}$/.test(hash)
}
