'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { HelpCircle, Loader2, Map as MapIcon, Maximize2, Minimize2, X } from 'lucide-react'

import {
  HOTSPOT_TIMEFRAMES,
  type HotspotGraphData,
  type HotspotGraphNode,
  type HotspotTimeframe,
  createEmptyHotspotGraph,
} from '@/lib/hotspot-graph'
import {
  buildHotspotSearchHref,
  createHotspotGraphCacheKey,
  formatBehaviorLabel,
  formatHotspotVolume,
  placeHotspotLabels,
  type ScreenNode,
} from '@/lib/hotspot-graph-view'

interface WalletActivity {
  address: string
  txCount: number
  totalVolume: number
}

interface HotspotMapProps {
  walletActivityMap: WalletActivity[]
  initialGraph: HotspotGraphData | null
  hotspotCount: number
  peakZone: string
  avgIntensity: number
  loading: boolean
}

interface ViewportState {
  offsetX: number
  offsetY: number
  scale: number
}

interface HoverState {
  node: HotspotGraphNode
  x: number
  y: number
}

interface CacheEntry {
  graph: HotspotGraphData
  expiresAt: number
}

interface SceneMetrics {
  plot: {
    left: number
    right: number
    top: number
    bottom: number
    width: number
    height: number
    centerX: number
    centerY: number
  }
  world: {
    minX: number
    maxX: number
    minY: number
    maxY: number
    width: number
    height: number
    centerX: number
    centerY: number
  }
  fitScale: number
}

const GRAPH_LIMIT = 500
const CACHE_DURATION = 30 * 1000
const DEFAULT_VIEWPORT: ViewportState = { offsetX: 0, offsetY: 0, scale: 1 }
const MIN_SCALE = 0.6
const MAX_SCALE = 6


function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function hexToRgba(hex: string, alpha: number): string {
  const normalized = hex.replace('#', '')
  const r = parseInt(normalized.slice(0, 2), 16)
  const g = parseInt(normalized.slice(2, 4), 16)
  const b = parseInt(normalized.slice(4, 6), 16)
  if ([r, g, b].some(Number.isNaN)) return `rgba(220, 38, 38, ${alpha})`
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function formatNetFlowRatio(value: number): string {
  const percent = value * 100
  const sign = percent > 0 ? '+' : ''
  return `${sign}${percent.toFixed(1)}%`
}

function readGraphCache(timeframe: HotspotTimeframe): HotspotGraphData | null {
  try {
    const raw = localStorage.getItem(createHotspotGraphCacheKey(timeframe, GRAPH_LIMIT))
    if (!raw) return null
    const parsed = JSON.parse(raw) as CacheEntry
    if (Date.now() > parsed.expiresAt) {
      localStorage.removeItem(createHotspotGraphCacheKey(timeframe, GRAPH_LIMIT))
      return null
    }
    return parsed.graph
  } catch {
    return null
  }
}

function writeGraphCache(timeframe: HotspotTimeframe, graph: HotspotGraphData): void {
  try {
    const payload: CacheEntry = {
      graph,
      expiresAt: Date.now() + CACHE_DURATION,
    }
    localStorage.setItem(createHotspotGraphCacheKey(timeframe, GRAPH_LIMIT), JSON.stringify(payload))
  } catch {
    // Ignore localStorage errors.
  }
}

function getSceneMetrics(graph: HotspotGraphData | null, width: number, height: number): SceneMetrics | null {
  if (!graph || graph.nodes.length === 0) return null

  const plot = {
    left: 28,
    right: width - 28,
    top: 28,
    bottom: height - 28,
    width: Math.max(width - 56, 1),
    height: Math.max(height - 56, 1),
    centerX: width / 2,
    centerY: height / 2,
  }

  const xs = graph.nodes.map(node => node.x)
  const ys = graph.nodes.map(node => node.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const rawWidth = Math.max(maxX - minX, 1)
  const rawHeight = Math.max(maxY - minY, 1)
  const padX = Math.max(rawWidth * 0.14, 22)
  const padY = Math.max(rawHeight * 0.14, 22)
  const world = {
    minX: minX - padX,
    maxX: maxX + padX,
    minY: minY - padY,
    maxY: maxY + padY,
    width: rawWidth + (padX * 2),
    height: rawHeight + (padY * 2),
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
  }

  return {
    plot,
    world,
    fitScale: Math.min(plot.width / world.width, plot.height / world.height),
  }
}

function clampViewport(viewport: ViewportState, scene: SceneMetrics | null): ViewportState {
  if (!scene) return viewport

  const contentWidth = scene.world.width * scene.fitScale * viewport.scale
  const contentHeight = scene.world.height * scene.fitScale * viewport.scale
  const overflowX = Math.max(0, (contentWidth - scene.plot.width) / 2)
  const overflowY = Math.max(0, (contentHeight - scene.plot.height) / 2)
  const pad = 18

  return {
    scale: clamp(viewport.scale, MIN_SCALE, MAX_SCALE),
    offsetX: clamp(viewport.offsetX, -overflowX - pad, overflowX + pad),
    offsetY: clamp(viewport.offsetY, -overflowY - pad, overflowY + pad),
  }
}

function worldToScreen(
  x: number,
  y: number,
  scene: SceneMetrics,
  viewport: ViewportState
): { x: number; y: number } {
  const sceneScale = scene.fitScale * viewport.scale
  return {
    x: scene.plot.centerX + ((x - scene.world.centerX) * sceneScale) + viewport.offsetX,
    y: scene.plot.centerY + ((y - scene.world.centerY) * sceneScale) + viewport.offsetY,
  }
}

function screenToWorld(
  x: number,
  y: number,
  scene: SceneMetrics,
  viewport: ViewportState
): { x: number; y: number } {
  const sceneScale = scene.fitScale * viewport.scale
  return {
    x: scene.world.centerX + ((x - scene.plot.centerX - viewport.offsetX) / sceneScale),
    y: scene.world.centerY + ((y - scene.plot.centerY - viewport.offsetY) / sceneScale),
  }
}

function getHoveredNode(
  nodes: ScreenNode[],
  canvas: HTMLCanvasElement | null,
  clientX: number,
  clientY: number
): HoverState | null {
  if (!canvas) return null
  const rect = canvas.getBoundingClientRect()
  const x = clientX - rect.left
  const y = clientY - rect.top

  const match = [...nodes]
    .sort((left, right) => right.screenRadius - left.screenRadius)
    .find((node) => {
      const dx = x - node.screenX
      const dy = y - node.screenY
      return Math.sqrt((dx * dx) + (dy * dy)) <= node.screenRadius + 2
    })

  if (!match) return null
  return { node: match, x, y }
}

export default function HotspotMap({
  walletActivityMap,
  initialGraph,
  hotspotCount,
  peakZone,
  avgIntensity,
  loading,
}: HotspotMapProps) {
  const router = useRouter()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const screenNodesRef = useRef<ScreenNode[]>([])
  const dragRef = useRef<{
    active: boolean
    startX: number
    startY: number
    originOffsetX: number
    originOffsetY: number
    nodeAddress: string | null
    moved: boolean
  }>({
    active: false,
    startX: 0,
    startY: 0,
    originOffsetX: 0,
    originOffsetY: 0,
    nodeAddress: null,
    moved: false,
  })

  const [timeframe, setTimeframe] = useState<HotspotTimeframe>('1h')
  const [graphByTimeframe, setGraphByTimeframe] = useState<Partial<Record<HotspotTimeframe, HotspotGraphData>>>(
    initialGraph ? { [initialGraph.timeframe]: initialGraph } : {}
  )
  const [graphLoading, setGraphLoading] = useState(false)
  const [graphError, setGraphError] = useState<string | null>(null)
  const [hovered, setHovered] = useState<HoverState | null>(null)
  const [viewport, setViewport] = useState<ViewportState>(DEFAULT_VIEWPORT)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [legendOpen, setLegendOpen] = useState(false)

  const graph = graphByTimeframe[timeframe] ?? null
  const isBusy = loading || graphLoading
  const hoveredCluster = hovered
    ? graph?.clusters.find(cluster => cluster.id === hovered.node.clusterId)
    : null

  useEffect(() => {
    if (!initialGraph) return
    setGraphByTimeframe((current) => ({
      ...current,
      [initialGraph.timeframe]: initialGraph,
    }))
    writeGraphCache(initialGraph.timeframe, initialGraph)
  }, [initialGraph])

  useEffect(() => {
    let cancelled = false

    async function loadGraph(): Promise<void> {
      if (graphByTimeframe[timeframe]) return

      const cached = readGraphCache(timeframe)
      if (cached) {
        setGraphByTimeframe((current) => ({ ...current, [timeframe]: cached }))
        return
      }

      setGraphLoading(true)
      setGraphError(null)

      try {
        const response = await fetch(`/api/network/hotspot-map?window=${timeframe}&limit=${GRAPH_LIMIT}`, {
          cache: 'no-store',
        })
        if (!response.ok) {
          throw new Error(`Hotspot graph request failed with ${response.status}`)
        }

        const result = await response.json()
        const nextGraph = (result?.graph ?? createEmptyHotspotGraph(timeframe)) as HotspotGraphData
        if (cancelled) return
        writeGraphCache(timeframe, nextGraph)
        setGraphByTimeframe((current) => ({ ...current, [timeframe]: nextGraph }))
      } catch (error) {
        console.error('[HotspotMap] Failed to fetch graph:', error)
        if (cancelled) return
        setGraphError('Failed to load the hotspot map for this window.')
        setGraphByTimeframe((current) => ({
          ...current,
          [timeframe]: createEmptyHotspotGraph(timeframe),
        }))
      } finally {
        if (!cancelled) {
          setGraphLoading(false)
        }
      }
    }

    loadGraph()

    return () => {
      cancelled = true
    }
  }, [graphByTimeframe, timeframe])

  useEffect(() => {
    setViewport(DEFAULT_VIEWPORT)
    setHovered(null)
  }, [timeframe])

  useEffect(() => {
    const handleResize = () => {
      setViewport((current) => ({ ...current }))
    }

    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  useEffect(() => {
    const handleChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', handleChange)
    return () => document.removeEventListener('fullscreenchange', handleChange)
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const width = canvas.offsetWidth
    const height = canvas.offsetHeight
    const dpr = window.devicePixelRatio || 1

    canvas.width = width * dpr
    canvas.height = height * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)

    const background = ctx.createLinearGradient(0, 0, width, height)
    background.addColorStop(0, '#04060d')
    background.addColorStop(0.45, '#07101b')
    background.addColorStop(1, '#04060d')
    ctx.fillStyle = background
    ctx.fillRect(0, 0, width, height)

    const scene = getSceneMetrics(graph, width, height)
    const activeViewport = clampViewport(viewport, scene)

    if (!scene || !graph || graph.nodes.length === 0) {
      ctx.textAlign = 'center'
      ctx.fillStyle = 'rgba(226, 232, 240, 0.82)'
      ctx.font = 'bold 18px sans-serif'
      ctx.fillText('No hotspot data available', width / 2, height / 2 - 12)
      ctx.fillStyle = 'rgba(148, 163, 184, 0.85)'
      ctx.font = '13px sans-serif'
      const fallbackWallets = walletActivityMap.length > 0
        ? `${walletActivityMap.length} active wallets are available in aggregate form.`
        : 'Retry once recent transfer data becomes available.'
      ctx.fillText(fallbackWallets, width / 2, height / 2 + 16)
      screenNodesRef.current = []
      return
    }

    const plot = scene.plot
    const screenNodes: ScreenNode[] = graph.nodes.map((node) => {
      const transformed = worldToScreen(node.x, node.y, scene, activeViewport)
      // Screen-space radius — only faintly reacts to zoom so that zooming in
      // spreads nodes apart (revealing sub-clusters) instead of bloating them.
      const zoomBoost = 1 + (Math.max(activeViewport.scale - 1, 0) * 0.12)
      return {
        ...node,
        screenX: transformed.x,
        screenY: transformed.y,
        screenRadius: clamp(node.radius * 0.5 * zoomBoost, 3.5, 13),
      }
    })
    screenNodesRef.current = screenNodes

    // World-anchored crosshair at the 50th-percentile origin (x=0, y=0 in world coords).
    // Drawing it via worldToScreen means it pans & zooms with the data, so a wallet to
    // the right of the vertical line is ALWAYS above the median cadence — regardless of
    // how the user has panned the view. This fixes the "axes lie after panning" problem.
    const origin = worldToScreen(0, 0, scene, activeViewport)
    ctx.save()
    ctx.beginPath()
    ctx.rect(plot.left, plot.top, plot.width, plot.height)
    ctx.clip()
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)'
    ctx.lineWidth = 1
    ctx.setLineDash([4, 6])
    ctx.beginPath()
    ctx.moveTo(origin.x, plot.top)
    ctx.lineTo(origin.x, plot.bottom)
    ctx.moveTo(plot.left, origin.y)
    ctx.lineTo(plot.right, origin.y)
    ctx.stroke()
    ctx.setLineDash([])

    // Tiny "50th %ile" tick marks so the crosshair is self-explanatory without text on canvas.
    ctx.fillStyle = 'rgba(148, 163, 184, 0.55)'
    ctx.font = '10px sans-serif'
    ctx.textAlign = 'left'
    if (origin.x > plot.left + 4 && origin.x < plot.right - 4) {
      ctx.fillText('median cadence', origin.x + 4, plot.top + 12)
    }
    if (origin.y > plot.top + 4 && origin.y < plot.bottom - 4) {
      ctx.fillText('median flow', plot.left + 6, origin.y - 4)
    }
    ctx.restore()

    ctx.save()
    ctx.beginPath()
    ctx.rect(plot.left, plot.top, plot.width, plot.height)
    ctx.clip()

    // Build a cluster-color lookup so each "often-traded-with" community gets its own hue
    // instead of everything rendering in red. This is what turns the heatmap from "one blob"
    // into a readable set of distinct trader communities.
    const clusterColorById = new Map<string, string>()
    for (const cluster of graph.clusters) {
      clusterColorById.set(cluster.id, cluster.color)
    }
    const colorForNode = (node: HotspotGraphNode): string =>
      clusterColorById.get(node.clusterId) ?? '#dc2626'

    for (const cluster of graph.clusters) {
      const center = worldToScreen(cluster.x, cluster.y, scene, activeViewport)
      const haloRadius = clamp((46 + (cluster.size * 0.55)) * Math.sqrt(activeViewport.scale), 46, 280)
      const gradient = ctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, haloRadius)
      gradient.addColorStop(0, hexToRgba(cluster.color, 0.18 + (cluster.density * 0.12)))
      gradient.addColorStop(0.5, hexToRgba(cluster.color, 0.07 + (cluster.density * 0.05)))
      gradient.addColorStop(1, hexToRgba(cluster.color, 0))
      ctx.fillStyle = gradient
      ctx.beginPath()
      ctx.arc(center.x, center.y, haloRadius, 0, Math.PI * 2)
      ctx.fill()
    }

    const hoveredAddress = hovered?.node.address ?? null

    for (const node of [...screenNodes].sort((left, right) =>
      left.screenRadius - right.screenRadius ||
      left.address.localeCompare(right.address)
    )) {
      const isHovered = hoveredAddress === node.address
      const baseColor = colorForNode(node)
      // Tighter glow (was 3.8×) so individual wallets stay distinct instead of smearing together.
      const glowRadius = node.screenRadius * (isHovered ? 3.0 : 2.1)
      const gradient = ctx.createRadialGradient(node.screenX, node.screenY, 0, node.screenX, node.screenY, glowRadius)
      const glowAlpha = isHovered ? 0.42 : 0.16 + (node.glow * 0.14)

      gradient.addColorStop(0, hexToRgba(baseColor, glowAlpha))
      gradient.addColorStop(0.55, hexToRgba(baseColor, glowAlpha * 0.55))
      gradient.addColorStop(1, hexToRgba(baseColor, 0))

      ctx.fillStyle = gradient
      ctx.beginPath()
      ctx.arc(node.screenX, node.screenY, glowRadius, 0, Math.PI * 2)
      ctx.fill()

      // Solid node core — fully opaque so adjacent wallets visually separate.
      ctx.fillStyle = isHovered ? '#ffffff' : hexToRgba(baseColor, 0.88 + (node.activityScore * 0.10))
      ctx.beginPath()
      ctx.arc(node.screenX, node.screenY, node.screenRadius, 0, Math.PI * 2)
      ctx.fill()

      // Thin dark outline on every node — the crucial trick for telling individual wallets
      // apart inside a dense cluster. Hovered nodes get a bright white ring on top of it.
      ctx.strokeStyle = 'rgba(4, 6, 13, 0.85)'
      ctx.lineWidth = 0.8
      ctx.beginPath()
      ctx.arc(node.screenX, node.screenY, node.screenRadius, 0, Math.PI * 2)
      ctx.stroke()

      if (isHovered) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(node.screenX, node.screenY, node.screenRadius + 3, 0, Math.PI * 2)
        ctx.stroke()
      }
    }

    const visibleNodes = screenNodes.filter((node) =>
      node.screenX + node.screenRadius > plot.left &&
      node.screenX - node.screenRadius < plot.right &&
      node.screenY + node.screenRadius > plot.top &&
      node.screenY - node.screenRadius < plot.bottom
    )

    const labels = placeHotspotLabels(visibleNodes, width, height, 6)
    const nodeByAddress = new Map(screenNodes.map((screenNode) => [screenNode.address, screenNode]))

    // Connector lines FIRST — so label pills draw on top of them.
    for (const label of labels) {
      const targetNode = nodeByAddress.get(label.address)
      if (!targetNode) continue
      // Pick the label-edge midpoint closest to the node so the connector looks tidy.
      const labelCX = label.x + (label.width / 2)
      const labelCY = label.y + (label.height / 2)
      const anchorX = targetNode.screenX < labelCX ? label.x : label.x + label.width
      const anchorY = targetNode.screenY < labelCY ? label.y : label.y + label.height
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(anchorX, anchorY)
      ctx.lineTo(targetNode.screenX, targetNode.screenY)
      ctx.stroke()
      // Small ring on the node end so it's obvious which wallet the label belongs to.
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.9)'
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.arc(targetNode.screenX, targetNode.screenY, targetNode.screenRadius + 2.5, 0, Math.PI * 2)
      ctx.stroke()
    }

    for (const label of labels) {
      const isHovered = hoveredAddress === label.address
      ctx.fillStyle = isHovered ? 'rgba(9, 13, 24, 0.98)' : 'rgba(9, 13, 24, 0.94)'
      ctx.strokeStyle = isHovered ? 'rgba(252, 165, 165, 0.50)' : 'rgba(148, 163, 184, 0.28)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.roundRect(label.x, label.y, label.width, label.height, 6)
      ctx.fill()
      ctx.stroke()

      ctx.fillStyle = '#f8fafc'
      ctx.font = 'bold 11px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(label.label, label.x + (label.width / 2), label.y + 13)
      ctx.fillStyle = 'rgba(252, 165, 165, 0.92)'
      ctx.font = '10px sans-serif'
      ctx.fillText(label.subLabel, label.x + (label.width / 2), label.y + 26)
    }

    ctx.restore()
  }, [avgIntensity, graph, hotspotCount, hovered, loading, peakZone, viewport, walletActivityMap.length])

  function handlePointerMove(event: React.MouseEvent<HTMLCanvasElement>): void {
    if (dragRef.current.active) {
      const deltaX = event.clientX - dragRef.current.startX
      const deltaY = event.clientY - dragRef.current.startY
      if (Math.abs(deltaX) > 3 || Math.abs(deltaY) > 3) {
        dragRef.current.moved = true
      }

      if (dragRef.current.moved) {
        const canvas = canvasRef.current
        const scene = canvas ? getSceneMetrics(graph, canvas.offsetWidth, canvas.offsetHeight) : null
        setViewport((current) => clampViewport({
          ...current,
          offsetX: dragRef.current.originOffsetX + deltaX,
          offsetY: dragRef.current.originOffsetY + deltaY,
        }, scene))
      }
      return
    }

    setHovered(getHoveredNode(screenNodesRef.current, canvasRef.current, event.clientX, event.clientY))
  }

  function handlePointerDown(event: React.MouseEvent<HTMLCanvasElement>): void {
    const hit = getHoveredNode(screenNodesRef.current, canvasRef.current, event.clientX, event.clientY)
    dragRef.current = {
      active: true,
      startX: event.clientX,
      startY: event.clientY,
      originOffsetX: viewport.offsetX,
      originOffsetY: viewport.offsetY,
      nodeAddress: hit?.node.address ?? null,
      moved: false,
    }
  }

  function handlePointerUp(): void {
    const dragState = dragRef.current
    dragRef.current.active = false

    if (!dragState.moved && dragState.nodeAddress) {
      router.push(buildHotspotSearchHref(dragState.nodeAddress))
    }
  }

  function handlePointerLeave(): void {
    dragRef.current.active = false
    setHovered(null)
  }

  function handleWheel(event: React.WheelEvent<HTMLCanvasElement>): void {
    event.preventDefault()
    const canvas = canvasRef.current
    if (!canvas) return

    const scene = getSceneMetrics(graph, canvas.offsetWidth, canvas.offsetHeight)
    if (!scene) return

    const rect = canvas.getBoundingClientRect()
    const cursorX = event.clientX - rect.left
    const cursorY = event.clientY - rect.top

    setViewport((current) => {
      const clampedCurrent = clampViewport(current, scene)
      const nextScale = clamp(clampedCurrent.scale * (event.deltaY > 0 ? 0.9 : 1.1), MIN_SCALE, MAX_SCALE)
      const worldPoint = screenToWorld(cursorX, cursorY, scene, clampedCurrent)
      const sceneScale = scene.fitScale * nextScale
      return clampViewport({
        scale: nextScale,
        offsetX: cursorX - (scene.plot.centerX + ((worldPoint.x - scene.world.centerX) * sceneScale)),
        offsetY: cursorY - (scene.plot.centerY + ((worldPoint.y - scene.world.centerY) * sceneScale)),
      }, scene)
    })
  }

  async function toggleFullscreen(): Promise<void> {
    const container = containerRef.current
    if (!container) return

    if (!document.fullscreenElement) {
      await container.requestFullscreen()
      return
    }

    await document.exitFullscreen()
  }

  return (
    <div ref={containerRef} className={`gradient-border rounded-xl p-6 ${isFullscreen ? 'bg-[#05080f]' : ''}`}>
      <div className="flex flex-col gap-4 mb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center space-x-2">
            <MapIcon className="text-primary-500" size={24} />
            <div>
              <h2 className="text-2xl font-bold text-white">Wallet Intelligence Hotspot Map</h2>
              <p className="text-sm text-gray-400">Where VET is moving — wallets mapped by cadence and flow, colored by the communities that trade together.</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isBusy && <Loader2 className="text-primary-500 animate-spin" size={18} />}
            <button
              onClick={() => setViewport(DEFAULT_VIEWPORT)}
              className="px-3 py-2 bg-gray-900 hover:bg-gray-800 rounded-lg text-xs text-gray-300 transition-colors"
            >
              Reset View
            </button>
            <button
              onClick={() => setLegendOpen((open) => !open)}
              className="p-2 bg-gray-900 hover:bg-gray-800 rounded-lg transition-colors"
              title="How to read this map"
              aria-label="Open map legend"
            >
              <HelpCircle className="text-primary-500" size={20} />
            </button>
            <button
              onClick={toggleFullscreen}
              className="p-2 bg-gray-900 hover:bg-gray-800 rounded-lg transition-colors"
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? (
                <Minimize2 className="text-primary-500" size={20} />
              ) : (
                <Maximize2 className="text-primary-500" size={20} />
              )}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {HOTSPOT_TIMEFRAMES.map((option) => (
            <button
              key={option}
              onClick={() => setTimeframe(option)}
              className={`px-3 py-1.5 rounded-lg border text-sm transition-colors ${
                timeframe === option
                  ? 'bg-primary-600 border-primary-500 text-white'
                  : 'bg-gray-950/80 border-gray-800 text-gray-300 hover:border-gray-700'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      {graphError && (
        <div className="mb-4 bg-red-900/20 border border-red-800/40 rounded-lg px-4 py-2">
          <p className="text-red-400 text-sm">{graphError}</p>
        </div>
      )}

      <div
        className="bg-black rounded-lg overflow-hidden relative"
        style={{ height: isFullscreen ? 'calc(100vh - 210px)' : '560px' }}
        onMouseLeave={handlePointerLeave}
      >
        <canvas
          ref={canvasRef}
          className="w-full h-full cursor-grab active:cursor-grabbing"
          onMouseMove={handlePointerMove}
          onMouseDown={handlePointerDown}
          onMouseUp={handlePointerUp}
          onWheel={handleWheel}
        />

        <div className="absolute top-4 left-4 bg-slate-950/86 backdrop-blur rounded-lg px-3 py-2 border border-slate-800">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="text-white font-semibold">{timeframe}</span>
            <span className="text-gray-300">
              {graph
                ? `${graph.displayedWallets.toLocaleString()} / ${graph.totalWallets.toLocaleString()} wallets`
                : 'Building map...'}
            </span>
          </div>
        </div>

        <div className="absolute bottom-4 left-4 bg-slate-950/82 backdrop-blur rounded-lg px-3 py-2 border border-slate-800">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <span className="text-gray-300">Peak: <span className="text-white">{peakZone}</span></span>
            <span className="text-gray-300">Intensity: <span className="text-white">{avgIntensity}%</span></span>
            <span className="text-gray-300">Hot wallets: <span className="text-white">{hotspotCount.toLocaleString()}</span></span>
          </div>
        </div>

        {legendOpen && (
          <div className="absolute top-4 right-4 z-30 w-[24rem] max-w-[calc(100%-2rem)] bg-slate-950 border border-slate-700 rounded-xl p-4 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-white font-semibold text-sm">How to read this map</h4>
              <button
                onClick={() => setLegendOpen(false)}
                className="p-1 rounded hover:bg-slate-800 transition-colors"
                aria-label="Close legend"
              >
                <X className="text-gray-400" size={16} />
              </button>
            </div>

            {/* Visual 2x2 quadrant grid. Left column = Y-axis labels; right column = the grid + X-axis labels. */}
            <div className="flex items-stretch gap-2">
              <div className="flex flex-col justify-between py-1 text-[10px] text-gray-500 leading-tight text-right shrink-0">
                <span>receivers ↑</span>
                <span>↓ senders</span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="bg-slate-900/80 rounded-md p-2 border-l-2 border-emerald-500/70">
                    <p className="text-[11px] font-semibold text-emerald-400 leading-tight">Patient holders</p>
                    <p className="text-[10px] text-gray-500 mt-1 leading-snug">cold-storage drips,<br />quiet accumulators</p>
                  </div>
                  <div className="bg-slate-900/80 rounded-md p-2 border-l-2 border-red-500/70">
                    <p className="text-[11px] font-semibold text-red-400 leading-tight">Exchange deposits</p>
                    <p className="text-[10px] text-gray-500 mt-1 leading-snug">hot wallets,<br />accumulating bots</p>
                  </div>
                  <div className="bg-slate-900/80 rounded-md p-2 border-l-2 border-amber-500/70">
                    <p className="text-[11px] font-semibold text-amber-400 leading-tight">One-time sellers</p>
                    <p className="text-[10px] text-gray-500 mt-1 leading-snug">cash-outs,<br />wallet drainers</p>
                  </div>
                  <div className="bg-slate-900/80 rounded-md p-2 border-l-2 border-violet-500/70">
                    <p className="text-[11px] font-semibold text-violet-400 leading-tight">Exchange payouts</p>
                    <p className="text-[10px] text-gray-500 mt-1 leading-snug">withdrawals,<br />MM outflows</p>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[10px] text-gray-500 mt-1.5 px-0.5">
                  <span>← quiet</span>
                  <span className="text-gray-600">cadence</span>
                  <span>active →</span>
                </div>
              </div>
            </div>

            {/* Dot size demo. */}
            <div className="flex items-center gap-2.5 mt-3.5 text-[11px]">
              <div className="flex items-end gap-1.5">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-slate-300" />
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-slate-300" />
                <span className="inline-block w-3.5 h-3.5 rounded-full bg-slate-300" />
              </div>
              <span className="text-gray-400">bigger dot = more activity</span>
            </div>

            {/* Color palette strip. */}
            <div className="mt-2.5 flex items-center gap-3 text-[11px]">
              <div className="flex items-center gap-0.5 shrink-0">
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: '#dc2626' }} />
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: '#f97316' }} />
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: '#eab308' }} />
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: '#22c55e' }} />
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: '#0ea5e9' }} />
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: '#a855f7' }} />
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: '#ec4899' }} />
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: '#14b8a6' }} />
              </div>
              <span className="text-gray-400">same color = wallets that trade together</span>
            </div>

            {/* Nav hints. */}
            <p className="mt-3 pt-3 border-t border-slate-800 text-[11px] text-gray-500 flex items-center gap-2 flex-wrap">
              <span><span className="text-gray-300">drag</span> to pan</span>
              <span className="text-slate-700">·</span>
              <span><span className="text-gray-300">scroll</span> to zoom</span>
              <span className="text-slate-700">·</span>
              <span><span className="text-gray-300">click</span> a dot to open it</span>
            </p>
          </div>
        )}

        {hovered && (
          <div
            className="absolute z-20 w-72 bg-slate-950 border border-slate-700 rounded-xl p-4 shadow-2xl pointer-events-none"
            style={{
              left: clamp(hovered.x + 18, 12, (containerRef.current?.clientWidth ?? 320) - 300),
              top: clamp(hovered.y + 18, 12, (containerRef.current?.clientHeight ?? 320) - 240),
            }}
          >
            <div className="flex items-start gap-2">
              {hoveredCluster && (
                <span
                  className="inline-block w-3 h-3 rounded-full flex-shrink-0 mt-1.5 ring-1 ring-slate-600"
                  style={{ backgroundColor: hoveredCluster.color }}
                  aria-hidden
                />
              )}
              <p className="text-white font-semibold text-sm break-all">{hovered.node.address}</p>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 mt-3 text-xs">
              <span className="text-gray-400">Behavior</span>
              <span className="text-right text-white">{formatBehaviorLabel(hovered.node.behaviorType)}</span>
              <span className="text-gray-400">Cluster</span>
              <span className="text-right text-white">{hoveredCluster?.label ?? hovered.node.clusterId}</span>
              <span className="text-gray-400">Transactions</span>
              <span className="text-right text-white">{hovered.node.txCount.toLocaleString()}</span>
              <span className="text-gray-400">Volume</span>
              <span className="text-right text-white">{formatHotspotVolume(hovered.node.totalVolume)}</span>
              <span className="text-gray-400">Inbound</span>
              <span className="text-right text-white">{formatHotspotVolume(hovered.node.inboundVolume)}</span>
              <span className="text-gray-400">Outbound</span>
              <span className="text-right text-white">{formatHotspotVolume(hovered.node.outboundVolume)}</span>
              <span className="text-gray-400">Net flow</span>
              <span className="text-right text-white">{formatNetFlowRatio(hovered.node.netFlowRatio)}</span>
              <span className="text-gray-400">Counterparties</span>
              <span className="text-right text-white">{hovered.node.counterpartCount.toLocaleString()}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
