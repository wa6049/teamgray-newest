// VeChain Network Configuration
export const VECHAIN_CONFIG = {
  mainnet: {
    nodeUrl: 'https://mainnet.vechain.org',
    explorerUrl: 'https://explore.vechain.org',
  },
  testnet: {
    nodeUrl: 'https://testnet.vechain.org',
    explorerUrl: 'https://explore-testnet.vechain.org',
  },
}

export const NETWORK = 'mainnet'
export const NODE_URL = VECHAIN_CONFIG[NETWORK].nodeUrl

// API Endpoints
export const API_ENDPOINTS = {
  blocks: '/blocks',
  block: (id: string) => `/blocks/${id}`,
  transactions: '/transactions',
  transaction: (id: string) => `/transactions/${id}`,
  accounts: '/accounts',
  account: (address: string) => `/accounts/${address}`,
  transfers: '/logs/transfer',
}

// Polling intervals (in milliseconds)
export const POLLING_INTERVALS = {
  blocks: 10000, // 10 seconds
  transactions: 5000, // 5 seconds
  stats: 30000, // 30 seconds
}
