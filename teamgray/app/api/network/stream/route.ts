import { getLatestBlock } from '@/lib/vechain-api'

export const dynamic = 'force-dynamic'

type StreamMessage =
  | {
      type: 'block'
      data: {
        number: number
        id: string
        timestamp: number
        gasUsed: number
        gasLimit: number
        transactions: number
      }
    }
  | {
      type: 'error'
      message: string
    }

function encodeSSE(event: string, payload: StreamMessage) {
  return `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`
}

export async function GET(request: Request) {
  const encoder = new TextEncoder()
  let pollInterval: ReturnType<typeof setInterval> | null = null
  let heartbeatInterval: ReturnType<typeof setInterval> | null = null
  let isClosed = false

  const cleanup = () => {
    if (isClosed) return
    isClosed = true
    if (pollInterval) {
      clearInterval(pollInterval)
      pollInterval = null
    }
    if (heartbeatInterval) {
      clearInterval(heartbeatInterval)
      heartbeatInterval = null
    }
  }

  const safeEnqueue = (controller: ReadableStreamDefaultController<Uint8Array>, chunk: Uint8Array) => {
    if (isClosed) return
    try {
      controller.enqueue(chunk)
    } catch {
      cleanup()
    }
  }

  request.signal.addEventListener('abort', cleanup)

  const stream = new ReadableStream({
    start(controller) {
      let lastBlockNumber: number | null = null

      const sendHeartbeat = () => {
        safeEnqueue(controller, encoder.encode(': heartbeat\n\n'))
      }

      const poll = async () => {
        if (isClosed) return

        try {
          const block = await getLatestBlock()

          if (lastBlockNumber === null || block.number > lastBlockNumber) {
            lastBlockNumber = block.number
            safeEnqueue(
              controller,
              encoder.encode(
                encodeSSE('block', {
                  type: 'block',
                  data: {
                    number: block.number,
                    id: block.id,
                    timestamp: block.timestamp,
                    gasUsed: block.gasUsed,
                    gasLimit: block.gasLimit,
                    transactions: block.transactions.length,
                  },
                })
              )
            )
          }
        } catch (error) {
          console.error('[network/stream] poll error:', error)
          safeEnqueue(
            controller,
            encoder.encode(
              encodeSSE('error', {
                type: 'error',
                message: 'Failed to poll latest block',
              })
            )
          )
        }
      }

      poll()
      pollInterval = setInterval(poll, 10_000)
      heartbeatInterval = setInterval(sendHeartbeat, 20_000)
    },
    cancel() {
      cleanup()
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  })
}
