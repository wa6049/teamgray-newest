'use client'

import { useEffect, useRef } from 'react'
import { Maximize2 } from 'lucide-react'
import { formatAddress } from '@/lib/utils'

interface FlowNode {
  address: string
  volume: number
  txCount: number
}

interface FlowEdge {
  from: string
  to: string
  weight: number
}

interface NetworkGraphProps {
  nodes: FlowNode[]
  edges: FlowEdge[]
  loading: boolean
}

export default function NetworkGraph({ nodes, edges, loading }: NetworkGraphProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    canvas.width = canvas.offsetWidth
    canvas.height = canvas.offsetHeight

    // Clear background
    ctx.fillStyle = '#0a0a0a'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    if (loading || nodes.length === 0) {
      // Draw placeholder while loading
      ctx.fillStyle = 'rgba(220, 38, 38, 0.08)'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = '#6b7280'
      ctx.font = '16px Arial, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(
        loading ? 'Loading network data...' : 'No data available',
        canvas.width / 2,
        canvas.height / 2
      )
      return
    }

    const cx = canvas.width / 2
    const cy = canvas.height / 2
    const layoutRadius = Math.min(canvas.width, canvas.height) * 0.33

    // Compute positions in a circle
    const maxTxCount = Math.max(...nodes.map(n => n.txCount), 1)
    const positions = nodes.map((node, idx) => {
      const angle = (idx / nodes.length) * Math.PI * 2 - Math.PI / 2
      return {
        x: cx + layoutRadius * Math.cos(angle),
        y: cy + layoutRadius * Math.sin(angle),
        size: 14 + Math.round((node.txCount / maxTxCount) * 28), // 14–42px
        node,
      }
    })

    // Build address → position index map
    const posMap = new Map<string, number>()
    nodes.forEach((n, i) => posMap.set(n.address, i))

    // Draw edges
    const maxWeight = Math.max(...edges.map(e => e.weight), 1)
    for (const edge of edges) {
      const fromIdx = posMap.get(edge.from)
      const toIdx = posMap.get(edge.to)
      if (fromIdx === undefined || toIdx === undefined) continue

      const from = positions[fromIdx]
      const to = positions[toIdx]
      const opacity = 0.12 + (edge.weight / maxWeight) * 0.4

      ctx.strokeStyle = `rgba(220, 38, 38, ${opacity})`
      ctx.lineWidth = 1 + (edge.weight / maxWeight) * 2
      ctx.beginPath()
      ctx.moveTo(from.x, from.y)
      ctx.lineTo(to.x, to.y)
      ctx.stroke()

      // Arrow head at midpoint toward destination
      const angle = Math.atan2(to.y - from.y, to.x - from.x)
      const midX = (from.x + to.x) / 2
      const midY = (from.y + to.y) / 2
      const arrowSize = 7

      ctx.fillStyle = `rgba(220, 38, 38, ${opacity + 0.2})`
      ctx.beginPath()
      ctx.moveTo(midX + arrowSize * Math.cos(angle), midY + arrowSize * Math.sin(angle))
      ctx.lineTo(
        midX - arrowSize * Math.cos(angle - Math.PI / 6),
        midY - arrowSize * Math.sin(angle - Math.PI / 6)
      )
      ctx.lineTo(
        midX - arrowSize * Math.cos(angle + Math.PI / 6),
        midY - arrowSize * Math.sin(angle + Math.PI / 6)
      )
      ctx.closePath()
      ctx.fill()
    }

    // Draw nodes
    positions.forEach(({ x, y, size, node }, idx) => {
      // Color by rank
      const nodeColor =
        idx === 0 ? '#dc2626'      // #1: red (highest volume)
        : idx <= 2 ? '#f97316'     // #2-3: orange
        : idx <= 4 ? '#eab308'     // #4-5: yellow
        : '#22c55e'                // #6-8: green

      // Outer glow
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, size)
      gradient.addColorStop(0, nodeColor + 'cc')
      gradient.addColorStop(0.5, nodeColor + '55')
      gradient.addColorStop(1, nodeColor + '00')

      ctx.fillStyle = gradient
      ctx.beginPath()
      ctx.arc(x, y, size, 0, Math.PI * 2)
      ctx.fill()

      // Inner solid circle
      ctx.fillStyle = nodeColor
      ctx.beginPath()
      ctx.arc(x, y, size * 0.55, 0, Math.PI * 2)
      ctx.fill()

      // Rank label inside the node
      ctx.fillStyle = '#ffffff'
      ctx.font = `bold ${Math.max(10, size * 0.5)}px Arial, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(idx + 1), x, y)

      // Address label below node
      ctx.fillStyle = '#9ca3af'
      ctx.font = '10px monospace'
      ctx.textBaseline = 'top'
      ctx.fillText(formatAddress(node.address, 5, 4), x, y + size + 6)

      // Tx count
      ctx.fillStyle = '#6b7280'
      ctx.font = '9px Arial, sans-serif'
      ctx.fillText(`${node.txCount} tx`, x, y + size + 18)
    })

    ctx.textBaseline = 'alphabetic'
  }, [nodes, edges, loading])

  return (
    <div className="gradient-border rounded-xl p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-2xl font-bold text-white">Network Graph Visualization</h2>
        <button className="p-2 bg-gray-900 hover:bg-gray-800 rounded-lg transition-colors">
          <Maximize2 className="text-primary-500" size={20} />
        </button>
      </div>

      <div className="bg-black rounded-lg overflow-hidden relative" style={{ height: '600px' }}>
        <canvas
          ref={canvasRef}
          className="w-full h-full"
          style={{ imageRendering: 'crisp-edges' }}
        />

        {/* Legend */}
        <div className="absolute bottom-4 left-4 bg-gray-900/90 backdrop-blur rounded-lg p-3 border border-gray-800">
          <h4 className="text-white font-semibold mb-2 text-sm">Legend</h4>
          <div className="space-y-1">
            <div className="flex items-center space-x-2">
              <div className="w-3 h-3 rounded-full bg-red-600"></div>
              <span className="text-gray-300 text-xs">Highest Volume (#1)</span>
            </div>
            <div className="flex items-center space-x-2">
              <div className="w-3 h-3 rounded-full bg-orange-500"></div>
              <span className="text-gray-300 text-xs">High Volume (#2–3)</span>
            </div>
            <div className="flex items-center space-x-2">
              <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
              <span className="text-gray-300 text-xs">Medium Volume (#4–5)</span>
            </div>
            <div className="flex items-center space-x-2">
              <div className="w-3 h-3 rounded-full bg-green-500"></div>
              <span className="text-gray-300 text-xs">Lower Volume (#6–8)</span>
            </div>
          </div>
        </div>

        {/* Info overlay */}
        <div className="absolute top-4 right-4 bg-gray-900/90 backdrop-blur rounded-lg p-3 border border-gray-800">
          <p className="text-gray-300 text-xs">
            Node size: <span className="text-white font-semibold">by tx count</span>
          </p>
          <p className="text-gray-300 text-xs mt-1">
            Color: <span className="text-white font-semibold">by volume rank</span>
          </p>
          <p className="text-gray-300 text-xs mt-1">
            Edges: <span className="text-white font-semibold">direct flows</span>
          </p>
        </div>
      </div>

      <div className="mt-4 p-4 bg-gray-900/30 rounded-lg border border-gray-800">
        <h4 className="text-white font-semibold mb-2">Graph Container</h4>
        <p className="text-gray-400 text-sm">
          Top {nodes.length} most active addresses by transfer volume. Node size reflects transaction count.
          Edges show direct transfer flows; edge thickness indicates frequency.
        </p>
      </div>
    </div>
  )
}
