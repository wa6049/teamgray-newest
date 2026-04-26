export const HOTSPOT_TIMEFRAMES = ['1h', '24h', '7d'] as const

export type HotspotTimeframe = (typeof HOTSPOT_TIMEFRAMES)[number]
export type HotspotGraphMode = 'real' | 'inferred'
export type WalletBehaviorType = 'accumulator' | 'distributor' | 'balanced' | 'bot-like'

export interface HotspotGraphTransfer {
  from: string
  to: string
  value: number
  timestamp: number
}

export interface HotspotGraphNode {
  address: string
  txCount: number
  totalVolume: number
  inboundCount: number
  outboundCount: number
  inboundVolume: number
  outboundVolume: number
  activityScore: number
  netFlowRatio: number
  behaviorType: WalletBehaviorType
  degree: number
  clusterId: string
  x: number
  y: number
  radius: number
  glow: number
  counterpartCount: number
  hubScore: number
  labelPriority: number
  dominantCounterpartyShare: number
}

export interface HotspotGraphEdge {
  source: string
  target: string
  txCount: number
  totalVolume: number
  weight: number
  inferred: boolean
}

export interface HotspotGraphCluster {
  id: string
  label: string
  size: number
  density: number
  x: number
  y: number
  color: string
}

export interface HotspotGraphData {
  timeframe: HotspotTimeframe
  mode: HotspotGraphMode
  modeReason: string
  xAxisLabel: string
  yAxisLabel: string
  nodes: HotspotGraphNode[]
  edges: HotspotGraphEdge[]
  clusters: HotspotGraphCluster[]
  totalWallets: number
  displayedWallets: number
  generatedAt: number
  windowSeconds: number
}

export interface HotspotGraphBuildOptions {
  limit?: number
  maxLimit?: number
  maxNeighborsPerNode?: number
  maxEdges?: number
  minRealEdges?: number
  now?: number
}

interface WorkingNode {
  address: string
  txCount: number
  totalVolume: number
  inboundCount: number
  outboundCount: number
  inboundVolume: number
  outboundVolume: number
  counterparties: Set<string>
  counterpartyTxCounts: Map<string, number>
  activityScore: number
  netFlowRatio: number
  degree: number
  clusterId: string
  xAnchor: number
  yAnchor: number
  x: number
  y: number
  radius: number
  glow: number
  counterpartCount: number
  hubScore: number
  labelPriority: number
  dominantCounterpartyShare: number
  behaviorType: WalletBehaviorType
}

interface WorkingEdge {
  source: string
  target: string
  txCount: number
  totalVolume: number
  weight: number
  inferred: boolean
}

interface ClusterSummary {
  id: string
  label: string
  size: number
  density: number
  x: number
  y: number
  color: string
}

interface LayoutLink {
  source: string
  target: string
  weight: number
}

const TIMEFRAME_SECONDS: Record<HotspotTimeframe, number> = {
  '1h': 60 * 60,
  '24h': 24 * 60 * 60,
  '7d': 7 * 24 * 60 * 60,
}

const CLUSTER_COLORS = [
  '#dc2626',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#0ea5e9',
  '#a855f7',
  '#ec4899',
  '#14b8a6',
]

const DEFAULT_LIMIT = 500
const MAX_LIMIT = 1000
const DEFAULT_MAX_NEIGHBORS = 8
const DEFAULT_MAX_EDGES = 1800
const DEFAULT_MIN_REAL_EDGES = 4

// Timeframe-aware layout: 24h has far more nodes, so it needs a bigger canvas,
// stronger repulsion, and more iterations — otherwise it collapses into a dense disc.
const LAYOUT_BY_TIMEFRAME: Record<HotspotTimeframe, {
  worldX: number
  worldY: number
  iterations: number
  repulsionSame: number
  repulsionCross: number
  minDistMult: number
  anchorSpread: number
}> = {
  '1h':  { worldX: 560, worldY: 430, iterations: 160, repulsionSame: 300, repulsionCross: 520, minDistMult: 1.80, anchorSpread: 1.80 },
  '24h': { worldX: 920, worldY: 700, iterations: 240, repulsionSame: 560, repulsionCross: 960, minDistMult: 2.20, anchorSpread: 1.90 },
  '7d':  { worldX: 1100, worldY: 820, iterations: 280, repulsionSame: 700, repulsionCross: 1150, minDistMult: 2.35, anchorSpread: 1.95 },
}

const X_AXIS_LABEL = 'Transaction Cadence Percentile  (left: quietest  →  right: most active)'
const Y_AXIS_LABEL = 'VET Flow Percentile  (top: strongest receivers  →  bottom: strongest senders)'

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function quantile(values: number[], ratio: number): number {
  if (values.length === 0) return 0
  const index = (values.length - 1) * clamp(ratio, 0, 1)
  const low = Math.floor(index)
  const high = Math.ceil(index)
  if (low === high) return values[low]
  const weight = index - low
  return values[low] + ((values[high] - values[low]) * weight)
}

function logNorm(value: number, maxValue: number): number {
  if (!Number.isFinite(value) || value <= 0 || maxValue <= 0) return 0
  return Math.log1p(value) / Math.log1p(maxValue)
}

function makeUndirectedKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

function defaultNode(address: string): WorkingNode {
  return {
    address,
    txCount: 0,
    totalVolume: 0,
    inboundCount: 0,
    outboundCount: 0,
    inboundVolume: 0,
    outboundVolume: 0,
    counterparties: new Set<string>(),
    counterpartyTxCounts: new Map<string, number>(),
    activityScore: 0,
    netFlowRatio: 0,
    degree: 0,
    clusterId: '',
    xAnchor: 0.5,
    yAnchor: 0.5,
    x: 0.5,
    y: 0.5,
    radius: 6,
    glow: 0.2,
    counterpartCount: 0,
    hubScore: 0,
    labelPriority: 0,
    dominantCounterpartyShare: 0,
    behaviorType: 'balanced',
  }
}

export function normalizeHotspotTimeframe(value: string | null | undefined): HotspotTimeframe {
  if (value === '24h' || value === '7d') return value
  return '1h'
}

export function getHotspotWindowSeconds(timeframe: HotspotTimeframe): number {
  return TIMEFRAME_SECONDS[timeframe]
}

export function createEmptyHotspotGraph(
  timeframe: HotspotTimeframe = '1h',
  mode: HotspotGraphMode = 'inferred',
  modeReason = 'No usable transfer graph data was available for this window.'
): HotspotGraphData {
  return {
    timeframe,
    mode,
    modeReason,
    xAxisLabel: X_AXIS_LABEL,
    yAxisLabel: Y_AXIS_LABEL,
    nodes: [],
    edges: [],
    clusters: [],
    totalWallets: 0,
    displayedWallets: 0,
    generatedAt: Date.now(),
    windowSeconds: getHotspotWindowSeconds(timeframe),
  }
}

function buildRealGraph(transfers: HotspotGraphTransfer[]): {
  nodes: Map<string, WorkingNode>
  edges: Map<string, WorkingEdge>
} {
  const nodes = new Map<string, WorkingNode>()
  const edges = new Map<string, WorkingEdge>()

  for (const transfer of transfers) {
    const from = transfer.from.toLowerCase()
    const to = transfer.to.toLowerCase()
    if (!from || !to || from === to) continue

    const value = Math.max(0, transfer.value)
    const fromNode = nodes.get(from) ?? defaultNode(from)
    const toNode = nodes.get(to) ?? defaultNode(to)

    fromNode.txCount++
    fromNode.totalVolume += value
    fromNode.outboundCount++
    fromNode.outboundVolume += value
    fromNode.counterparties.add(to)
    fromNode.counterpartyTxCounts.set(to, (fromNode.counterpartyTxCounts.get(to) ?? 0) + 1)
    nodes.set(from, fromNode)

    toNode.txCount++
    toNode.totalVolume += value
    toNode.inboundCount++
    toNode.inboundVolume += value
    toNode.counterparties.add(from)
    toNode.counterpartyTxCounts.set(from, (toNode.counterpartyTxCounts.get(from) ?? 0) + 1)
    nodes.set(to, toNode)

    const edgeKey = `${from}->${to}`
    const edge = edges.get(edgeKey) ?? {
      source: from,
      target: to,
      txCount: 0,
      totalVolume: 0,
      weight: 0,
      inferred: false,
    }
    edge.txCount++
    edge.totalVolume += value
    edges.set(edgeKey, edge)
  }

  return { nodes, edges }
}

function computeNodeMetrics(nodes: Map<string, WorkingNode>): void {
  const nodeList = Array.from(nodes.values())
  const maxTxCount = Math.max(...nodeList.map(node => node.txCount), 1)
  const maxVolume = Math.max(...nodeList.map(node => node.totalVolume), 1)
  const maxCounterparts = Math.max(...nodeList.map(node => node.counterparties.size), 1)
  const txCounts = nodeList.map(node => node.txCount).sort((a, b) => a - b)
  const botIndex = Math.max(0, Math.floor(txCounts.length * 0.9) - 1)
  const botThreshold = txCounts[botIndex] ?? 0

  for (const node of nodeList) {
    node.counterpartCount = node.counterparties.size

    const txScore = logNorm(node.txCount, maxTxCount)
    const volumeScore = logNorm(node.totalVolume, maxVolume)
    node.activityScore = (txScore + volumeScore) / 2

    const volumeTotal = node.inboundVolume + node.outboundVolume
    const countTotal = node.inboundCount + node.outboundCount
    node.netFlowRatio = volumeTotal > 0
      ? (node.inboundVolume - node.outboundVolume) / volumeTotal
      : countTotal > 0
        ? (node.inboundCount - node.outboundCount) / countTotal
        : 0

    let dominantCounterpartyShare = 0
    for (const txCount of node.counterpartyTxCounts.values()) {
      dominantCounterpartyShare = Math.max(dominantCounterpartyShare, txCount / Math.max(node.txCount, 1))
    }
    node.dominantCounterpartyShare = dominantCounterpartyShare

    const lowDiversity = node.counterpartCount <= Math.max(2, Math.round(node.txCount * 0.15))
    const repetitiveFlow = dominantCounterpartyShare >= 0.6
    const botLike = node.txCount >= botThreshold && node.txCount >= 5 && (lowDiversity || repetitiveFlow)

    if (botLike) {
      node.behaviorType = 'bot-like'
    } else if (node.netFlowRatio >= 0.18) {
      node.behaviorType = 'accumulator'
    } else if (node.netFlowRatio <= -0.18) {
      node.behaviorType = 'distributor'
    } else {
      node.behaviorType = 'balanced'
    }

    const diversityScore = logNorm(node.counterpartCount, maxCounterparts)
    node.hubScore = (node.activityScore * 0.65) + (diversityScore * 0.35)
    node.labelPriority = node.hubScore
  }
}

function selectNodes(
  nodes: Map<string, WorkingNode>,
  requestedLimit: number,
  maxLimit: number
): WorkingNode[] {
  const limit = clamp(requestedLimit, 50, maxLimit)
  return Array.from(nodes.values())
    .sort((left, right) =>
      right.hubScore - left.hubScore ||
      right.activityScore - left.activityScore ||
      right.totalVolume - left.totalVolume ||
      left.address.localeCompare(right.address)
    )
    .slice(0, limit)
}

function scoreEdges(edges: WorkingEdge[]): WorkingEdge[] {
  const maxTxCount = Math.max(...edges.map(edge => edge.txCount), 1)
  const maxVolume = Math.max(...edges.map(edge => edge.totalVolume), 1)

  return edges.map((edge) => ({
    ...edge,
    weight: (logNorm(edge.txCount, maxTxCount) * 0.6) + (logNorm(edge.totalVolume, maxVolume) * 0.4),
  }))
}

function limitEdges(
  edges: WorkingEdge[],
  maxNeighborsPerNode: number,
  maxEdges: number
): WorkingEdge[] {
  const selected: WorkingEdge[] = []
  const counts = new Map<string, number>()

  for (const edge of [...edges].sort((left, right) =>
    right.weight - left.weight ||
    right.txCount - left.txCount ||
    right.totalVolume - left.totalVolume ||
    `${left.source}:${left.target}`.localeCompare(`${right.source}:${right.target}`)
  )) {
    const sourceCount = counts.get(edge.source) ?? 0
    const targetCount = counts.get(edge.target) ?? 0
    if (sourceCount >= maxNeighborsPerNode || targetCount >= maxNeighborsPerNode) continue
    selected.push(edge)
    counts.set(edge.source, sourceCount + 1)
    counts.set(edge.target, targetCount + 1)
    if (selected.length >= maxEdges) break
  }

  return selected
}

function buildInferredEdges(nodes: WorkingNode[]): WorkingEdge[] {
  if (nodes.length < 2) return []

  const candidates = new Map<string, WorkingEdge>()

  for (let i = 0; i < nodes.length; i++) {
    const source = nodes[i]
    const neighbors: Array<{ target: WorkingNode; similarity: number }> = []

    for (let j = 0; j < nodes.length; j++) {
      if (i === j) continue
      const target = nodes[j]
      const activityDistance = Math.abs(source.activityScore - target.activityScore)
      const flowDistance = Math.abs(source.netFlowRatio - target.netFlowRatio) / 2
      const counterpartDistance = Math.abs(
        logNorm(source.counterpartCount, Math.max(source.counterpartCount, target.counterpartCount, 1)) -
        logNorm(target.counterpartCount, Math.max(source.counterpartCount, target.counterpartCount, 1))
      )

      const similarity = 1 - ((activityDistance * 0.45) + (flowDistance * 0.4) + (counterpartDistance * 0.15))
      if (similarity <= 0.62) continue
      neighbors.push({ target, similarity })
    }

    neighbors
      .sort((left, right) => right.similarity - left.similarity || left.target.address.localeCompare(right.target.address))
      .slice(0, 3)
      .forEach(({ target, similarity }) => {
        const key = makeUndirectedKey(source.address, target.address)
        const existing = candidates.get(key)
        if (!existing || similarity > existing.weight) {
          candidates.set(key, {
            source: source.address < target.address ? source.address : target.address,
            target: source.address < target.address ? target.address : source.address,
            txCount: 0,
            totalVolume: 0,
            weight: clamp(similarity, 0.2, 1),
            inferred: true,
          })
        }
      })
  }

  return Array.from(candidates.values())
}

function buildAdjacency(nodes: WorkingNode[], edges: WorkingEdge[]): Map<string, Map<string, number>> {
  const adjacency = new Map<string, Map<string, number>>()

  for (const node of nodes) {
    adjacency.set(node.address, new Map())
  }

  for (const edge of edges) {
    if (!adjacency.has(edge.source) || !adjacency.has(edge.target)) continue
    const sourceNeighbors = adjacency.get(edge.source)!
    const targetNeighbors = adjacency.get(edge.target)!
    sourceNeighbors.set(edge.target, (sourceNeighbors.get(edge.target) ?? 0) + edge.weight)
    targetNeighbors.set(edge.source, (targetNeighbors.get(edge.source) ?? 0) + edge.weight)
  }

  return adjacency
}

function assignClusters(nodes: WorkingNode[], edges: WorkingEdge[]): ClusterSummary[] {
  if (nodes.length === 0) return []

  const maxEdgeWeight = Math.max(...edges.map(edge => edge.weight), 0)
  const communityThreshold = edges.some(edge => edge.inferred)
    ? 0
    : Math.max(0.42, maxEdgeWeight * 0.48)
  const communityEdges = edges.filter(edge => edge.inferred || edge.weight >= communityThreshold)

  const adjacency = buildAdjacency(nodes, communityEdges)
  const labels = new Map<string, string>()
  const degreeByNode = new Map<string, number>()

  for (const node of nodes) {
    labels.set(node.address, node.address)
    const degree = Array.from(adjacency.get(node.address)?.values() ?? []).reduce((sum, weight) => sum + weight, 0)
    degreeByNode.set(node.address, degree)
  }

  const orderedNodes = [...nodes].sort((left, right) =>
    (degreeByNode.get(right.address) ?? 0) - (degreeByNode.get(left.address) ?? 0) ||
    left.address.localeCompare(right.address)
  )

  for (let iteration = 0; iteration < 20; iteration++) {
    let changed = false

    for (const node of orderedNodes) {
      const neighborWeights = adjacency.get(node.address)
      if (!neighborWeights || neighborWeights.size === 0) continue

      const labelScores = new Map<string, number>()
      for (const [neighborAddress, weight] of neighborWeights.entries()) {
        const neighborLabel = labels.get(neighborAddress) ?? neighborAddress
        labelScores.set(neighborLabel, (labelScores.get(neighborLabel) ?? 0) + weight)
      }

      const bestLabel = [...labelScores.entries()]
        .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))[0]?.[0]

      if (bestLabel && bestLabel !== labels.get(node.address)) {
        labels.set(node.address, bestLabel)
        changed = true
      }
    }

    if (!changed) break
  }

  const grouped = new Map<string, WorkingNode[]>()
  for (const node of nodes) {
    const label = labels.get(node.address) ?? node.address
    const group = grouped.get(label) ?? []
    group.push(node)
    grouped.set(label, group)
  }

  const orderedGroups = Array.from(grouped.values()).sort((left, right) =>
    right.length - left.length ||
    left[0].address.localeCompare(right[0].address)
  )

  const clusters: ClusterSummary[] = []
  const internalEdgeWeights = new Map<string, number>()
  const internalEdgeCounts = new Map<string, number>()

  for (let index = 0; index < orderedGroups.length; index++) {
    const members = orderedGroups[index].sort((left, right) =>
      right.hubScore - left.hubScore || left.address.localeCompare(right.address)
    )
    const clusterId = `cluster-${index + 1}`
    const color = CLUSTER_COLORS[index % CLUSTER_COLORS.length]

    for (const member of members) {
      member.clusterId = clusterId
    }

    internalEdgeWeights.set(clusterId, 0)
    internalEdgeCounts.set(clusterId, 0)
    clusters.push({
      id: clusterId,
      label: `Cluster ${index + 1}`,
      size: members.length,
      density: 0,
      x: 0.5,
      y: 0.5,
      color,
    })
  }

  const clusterByNode = new Map(nodes.map(node => [node.address, node.clusterId]))
  for (const edge of edges) {
    const sourceCluster = clusterByNode.get(edge.source)
    const targetCluster = clusterByNode.get(edge.target)
    if (!sourceCluster || sourceCluster !== targetCluster) continue
    internalEdgeWeights.set(sourceCluster, (internalEdgeWeights.get(sourceCluster) ?? 0) + edge.weight)
    internalEdgeCounts.set(sourceCluster, (internalEdgeCounts.get(sourceCluster) ?? 0) + 1)
  }

  for (const cluster of clusters) {
    const members = nodes.filter(node => node.clusterId === cluster.id)
    const possibleEdges = Math.max((members.length * (members.length - 1)) / 2, 1)
    const density = (internalEdgeCounts.get(cluster.id) ?? 0) / possibleEdges
    cluster.density = clamp((density * 0.7) + ((internalEdgeWeights.get(cluster.id) ?? 0) / Math.max(members.length, 1) * 0.3), 0.08, 1)
  }

  return clusters
}

function buildLayoutLinks(edges: WorkingEdge[]): LayoutLink[] {
  const links = new Map<string, LayoutLink>()

  for (const edge of edges) {
    const key = makeUndirectedKey(edge.source, edge.target)
    const existing = links.get(key)
    if (existing) {
      existing.weight += edge.weight
    } else {
      links.set(key, {
        source: edge.source < edge.target ? edge.source : edge.target,
        target: edge.source < edge.target ? edge.target : edge.source,
        weight: edge.weight,
      })
    }
  }

  return Array.from(links.values()).map((link) => ({
    ...link,
    weight: clamp(link.weight, 0.05, 1.4),
  }))
}

function computeClusterCenters(nodes: WorkingNode[], clusters: ClusterSummary[]): void {
  for (const cluster of clusters) {
    const members = nodes.filter(node => node.clusterId === cluster.id)
    if (members.length === 0) continue

    const x = members.reduce((sum, node) => sum + node.xAnchor, 0) / members.length
    const y = members.reduce((sum, node) => sum + node.yAnchor, 0) / members.length
    cluster.x = x
    cluster.y = y

    const sortedMembers = [...members].sort((left, right) =>
      right.hubScore - left.hubScore || left.address.localeCompare(right.address)
    )
    const ringRadius = clamp(22 + (members.length * 0.72), 22, 90)

    sortedMembers.forEach((node, index) => {
      const angle = members.length === 1 ? 0 : (index / members.length) * Math.PI * 2
      const offsetScale = 0.72 + ((1 - node.activityScore) * 0.32)
      node.x = x + (Math.cos(angle) * ringRadius * offsetScale)
      node.y = y + (Math.sin(angle) * ringRadius * 0.86)
    })
  }
}

function runDeterministicLayout(
  nodes: WorkingNode[],
  edges: WorkingEdge[],
  clusters: ClusterSummary[],
  timeframe: HotspotTimeframe
): void {
  if (nodes.length === 0) return

  const layoutConfig = LAYOUT_BY_TIMEFRAME[timeframe]

  computeClusterCenters(nodes, clusters)

  const nodeByAddress = new Map(nodes.map(node => [node.address, node]))
  const clusterById = new Map(clusters.map(cluster => [cluster.id, cluster]))
  const layoutLinks = buildLayoutLinks(edges)

  for (const link of layoutLinks) {
    const source = nodeByAddress.get(link.source)
    const target = nodeByAddress.get(link.target)
    if (!source || !target) continue
    source.degree += link.weight
    target.degree += link.weight
  }

  const maxDegree = Math.max(...nodes.map(node => node.degree), 1)
  const maxVolume = Math.max(...nodes.map(node => node.totalVolume), 1)
  const maxTxCount = Math.max(...nodes.map(node => node.txCount), 1)

  for (const node of nodes) {
    const sizeScore = node.totalVolume > 0
      ? logNorm(node.totalVolume, maxVolume)
      : logNorm(node.txCount, maxTxCount)

    node.radius = 6 + (sizeScore * 18)
    node.hubScore = (logNorm(node.degree, maxDegree) * 0.6) + (node.activityScore * 0.4)
    node.labelPriority = (node.hubScore * 0.55) + (node.activityScore * 0.25) + (sizeScore * 0.2)
  }

  const pairList = [...nodes].sort((left, right) => left.address.localeCompare(right.address))

  for (let iteration = 0; iteration < layoutConfig.iterations; iteration++) {
    const alpha = 0.12 - (iteration / layoutConfig.iterations) * 0.085
    const forceByNode = new Map<string, { x: number; y: number }>()

    for (const node of pairList) {
      forceByNode.set(node.address, { x: 0, y: 0 })
      const cluster = clusterById.get(node.clusterId)
      if (!cluster) continue
      const anchorForce = forceByNode.get(node.address)!
      // Soft individual anchor pull — just enough to keep each wallet near its percentile position.
      anchorForce.x += (node.xAnchor - node.x) * 0.028
      anchorForce.y += (node.yAnchor - node.y) * 0.028
      // Strong cluster cohesion — keeps each "often-traded-with" community visually tight
      // so the user sees discrete colored groups rather than one continuous smear.
      anchorForce.x += (cluster.x - node.x) * (0.058 + cluster.density * 0.018)
      anchorForce.y += (cluster.y - node.y) * (0.058 + cluster.density * 0.018)
    }

    for (let i = 0; i < pairList.length; i++) {
      const source = pairList[i]
      for (let j = i + 1; j < pairList.length; j++) {
        const target = pairList[j]
        const dx = source.x - target.x
        const dy = source.y - target.y
        const distSq = Math.max((dx * dx) + (dy * dy), 36)
        const dist = Math.sqrt(distSq)
        const sameCluster = source.clusterId === target.clusterId
        const repulsion = (sameCluster ? layoutConfig.repulsionSame : layoutConfig.repulsionCross) / distSq
        const minDistance = (source.radius + target.radius) * layoutConfig.minDistMult
        const collision = dist < minDistance
          ? (minDistance - dist) * 0.32
          : 0

        const fx = (dx / dist) * (repulsion + collision)
        const fy = (dy / dist) * (repulsion + collision)

        const sourceForce = forceByNode.get(source.address)!
        const targetForce = forceByNode.get(target.address)!
        sourceForce.x += fx
        sourceForce.y += fy
        targetForce.x -= fx
        targetForce.y -= fy
      }
    }

    for (const link of layoutLinks) {
      const source = nodeByAddress.get(link.source)
      const target = nodeByAddress.get(link.target)
      if (!source || !target) continue

      const dx = target.x - source.x
      const dy = target.y - source.y
      const dist = Math.max(Math.sqrt((dx * dx) + (dy * dy)), 0.0001)
      const idealDistance = 18 + ((1 - clamp(link.weight, 0, 1)) * 72)
      const spring = (dist - idealDistance) * (0.012 + clamp(link.weight, 0, 1) * 0.032)

      const fx = (dx / dist) * spring
      const fy = (dy / dist) * spring
      const sourceForce = forceByNode.get(source.address)!
      const targetForce = forceByNode.get(target.address)!
      sourceForce.x += fx
      sourceForce.y += fy
      targetForce.x -= fx
      targetForce.y -= fy
    }

    for (const node of pairList) {
      const force = forceByNode.get(node.address)
      if (!force) continue
      node.x = clamp(node.x + force.x * alpha, -layoutConfig.worldX, layoutConfig.worldX)
      node.y = clamp(node.y + force.y * alpha, -layoutConfig.worldY, layoutConfig.worldY)
    }
  }

  for (const cluster of clusters) {
    const members = nodes.filter(node => node.clusterId === cluster.id)
    if (members.length === 0) continue
    cluster.x = members.reduce((sum, node) => sum + node.x, 0) / members.length
    cluster.y = members.reduce((sum, node) => sum + node.y, 0) / members.length
  }

  for (const node of nodes) {
    const cluster = clusterById.get(node.clusterId)
    const density = cluster?.density ?? 0.2
    node.glow = clamp((node.activityScore * 0.55) + (density * 0.45), 0.2, 1)
  }
}

function toGraphData(
  timeframe: HotspotTimeframe,
  mode: HotspotGraphMode,
  modeReason: string,
  totalWallets: number,
  nodes: WorkingNode[],
  edges: WorkingEdge[],
  clusters: ClusterSummary[],
  generatedAt: number
): HotspotGraphData {
  return {
    timeframe,
    mode,
    modeReason,
    xAxisLabel: X_AXIS_LABEL,
    yAxisLabel: Y_AXIS_LABEL,
    nodes: nodes.map((node) => ({
      address: node.address,
      txCount: node.txCount,
      totalVolume: node.totalVolume,
      inboundCount: node.inboundCount,
      outboundCount: node.outboundCount,
      inboundVolume: node.inboundVolume,
      outboundVolume: node.outboundVolume,
      activityScore: node.activityScore,
      netFlowRatio: node.netFlowRatio,
      behaviorType: node.behaviorType,
      degree: node.degree,
      clusterId: node.clusterId,
      x: node.x,
      y: node.y,
      radius: node.radius,
      glow: node.glow,
      counterpartCount: node.counterpartCount,
      hubScore: node.hubScore,
      labelPriority: node.labelPriority,
      dominantCounterpartyShare: node.dominantCounterpartyShare,
    })),
    edges: edges.map((edge) => ({
      source: edge.source,
      target: edge.target,
      txCount: edge.txCount,
      totalVolume: edge.totalVolume,
      weight: edge.weight,
      inferred: edge.inferred,
    })),
    clusters,
    totalWallets,
    displayedWallets: nodes.length,
    generatedAt,
    windowSeconds: getHotspotWindowSeconds(timeframe),
  }
}

export function buildHotspotGraph(
  transfers: HotspotGraphTransfer[],
  timeframe: HotspotTimeframe,
  options: HotspotGraphBuildOptions = {}
): HotspotGraphData {
  if (transfers.length === 0) {
    return createEmptyHotspotGraph(timeframe)
  }

  const {
    limit = DEFAULT_LIMIT,
    maxLimit = MAX_LIMIT,
    maxNeighborsPerNode = DEFAULT_MAX_NEIGHBORS,
    maxEdges = DEFAULT_MAX_EDGES,
    minRealEdges = DEFAULT_MIN_REAL_EDGES,
    now = Date.now(),
  } = options

  const { nodes: rawNodes, edges: rawEdges } = buildRealGraph(transfers)
  computeNodeMetrics(rawNodes)

  const selectedNodes = selectNodes(rawNodes, limit, maxLimit)
  if (selectedNodes.length === 0) {
    return createEmptyHotspotGraph(timeframe)
  }

  const selectedNodeSet = new Set(selectedNodes.map(node => node.address))
  const scoredEdges = scoreEdges(
    Array.from(rawEdges.values()).filter(edge =>
      selectedNodeSet.has(edge.source) && selectedNodeSet.has(edge.target)
    )
  )

  let mode: HotspotGraphMode = 'real'
  let modeReason = 'Derived from real sender-to-recipient transfer relationships.'
  let selectedEdges = limitEdges(scoredEdges, maxNeighborsPerNode, maxEdges)

  if (selectedEdges.length < minRealEdges) {
    const inferredEdges = buildInferredEdges(selectedNodes)
    if (inferredEdges.length > 0) {
      mode = 'inferred'
      modeReason = 'Real links were too sparse for a stable graph, so similarity-based behavioral edges are shown.'
      selectedEdges = inferredEdges
    }
  }

  const clusters = assignClusters(selectedNodes, selectedEdges)

  // New axis semantics:
  //   X = transaction cadence (tx per hour of the window, log-scaled) — left quiet, right high-frequency
  //   Y = net VET flow direction (raw, no center-compression) — top net receiver, bottom net sender
  // This makes the quadrants interpretable for a VeChain analyst:
  //   top-right   = high-cadence accumulators (exchange deposit hot wallets, accumulating bots)
  //   bottom-right = high-cadence distributors (exchange payout wallets, market-maker outflows)
  //   top-left    = patient HODLers / cold-storage drips
  //   bottom-left = one-time sellers / wallet drainers
  const layoutConfig = LAYOUT_BY_TIMEFRAME[timeframe]
  const hoursInWindow = getHotspotWindowSeconds(timeframe) / 3600
  const nodeCount = selectedNodes.length

  // Rank-percentile anchors.
  // VeChain wallet activity is extremely right-skewed (a handful of bots, a long tail of
  // occasional users). Using log-normalized cadence still crushes the majority into the
  // left third of the canvas. Replacing that with a percentile rank gives every wallet
  // its own X-coordinate based on its place in the distribution — left 10% = slowest 10%,
  // right 10% = fastest 10%. The same trick on Y turns a squished flow-ratio column into
  // an evenly populated axis where top = strongest net receivers, bottom = strongest senders.
  const cadenceEntries = selectedNodes
    .map(node => ({ address: node.address, value: node.txCount / Math.max(hoursInWindow, 1) }))
    .sort((left, right) =>
      left.value - right.value ||
      left.address.localeCompare(right.address)
    )
  const cadenceRankByAddress = new Map<string, number>()
  cadenceEntries.forEach((entry, index) => {
    cadenceRankByAddress.set(entry.address, index / Math.max(nodeCount - 1, 1))
  })

  const flowEntries = [...selectedNodes].sort((left, right) =>
    left.netFlowRatio - right.netFlowRatio ||
    left.address.localeCompare(right.address)
  )
  const flowRankByAddress = new Map<string, number>()
  flowEntries.forEach((entry, index) => {
    flowRankByAddress.set(entry.address, index / Math.max(nodeCount - 1, 1))
  })

  for (const node of selectedNodes) {
    const xRank = cadenceRankByAddress.get(node.address) ?? 0.5
    const yRank = flowRankByAddress.get(node.address) ?? 0.5
    node.xAnchor = (xRank - 0.5) * (layoutConfig.worldX * layoutConfig.anchorSpread)
    node.yAnchor = (0.5 - yRank) * (layoutConfig.worldY * layoutConfig.anchorSpread)
  }

  runDeterministicLayout(selectedNodes, selectedEdges, clusters, timeframe)

  return toGraphData(
    timeframe,
    mode,
    modeReason,
    rawNodes.size,
    selectedNodes.sort((left, right) => right.labelPriority - left.labelPriority || left.address.localeCompare(right.address)),
    selectedEdges,
    clusters,
    now
  )
}
