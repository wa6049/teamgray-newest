'use client'

import { useEffect } from 'react'

type BlockMsg = {
  number?: number
  id?: string
  parentID?: string
  size?: number
}

type Options = {
  onBlock: (block: BlockMsg) => void
}

let socket: WebSocket | null = null
let listeners = new Set<(b: BlockMsg) => void>()
let reconnectTimer: number | null = null

function ensureConnected() {
  if (socket) return

  socket = new WebSocket('wss://mainnet.vechain.org/subscriptions/block')

  socket.onmessage = (event) => {
    try {
      const block: BlockMsg = JSON.parse(String(event.data))
      listeners.forEach((fn) => fn(block))
    } catch {
      // ignore malformed frames
    }
  }

  socket.onclose = () => {
    socket = null
    if (reconnectTimer) window.clearTimeout(reconnectTimer)
    reconnectTimer = window.setTimeout(ensureConnected, 1000)
  }

  socket.onerror = () => {
    try { socket?.close() } catch {}
  }
}

export function useVechainBlockSubscription({ onBlock }: Options) {
  useEffect(() => {
    listeners.add(onBlock)
    ensureConnected()

    return () => {
      listeners.delete(onBlock)
      // keep socket alive for app lifetime
    }
  }, [onBlock])
}
