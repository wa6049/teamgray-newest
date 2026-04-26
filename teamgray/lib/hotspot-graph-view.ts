import { formatAddress } from './utils'
import type { HotspotGraphNode, HotspotTimeframe, WalletBehaviorType } from './hotspot-graph'

export const HOTSPOT_GRAPH_CACHE_PREFIX = 'vechain_hotspot_graph'

export interface ScreenNode extends HotspotGraphNode {
  screenX: number
  screenY: number
  screenRadius: number
}

export interface PlacedLabel {
  address: string
  label: string
  subLabel: string
  x: number
  y: number
  width: number
  height: number
}

export function createHotspotGraphCacheKey(timeframe: HotspotTimeframe, limit: number = 500): string {
  return `${HOTSPOT_GRAPH_CACHE_PREFIX}:${timeframe}:${limit}`
}

export function buildHotspotSearchHref(address: string): string {
  return `/search?address=${address}`
}

export function formatHotspotVolume(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M VET`
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K VET`
  if (value >= 100) return `${Math.round(value)} VET`
  return `${value.toFixed(2)} VET`
}

export function formatBehaviorLabel(type: WalletBehaviorType): string {
  switch (type) {
    case 'accumulator':
      return 'Accumulator'
    case 'distributor':
      return 'Distributor'
    case 'bot-like':
      return 'Bot-like'
    default:
      return 'Balanced'
  }
}

export function selectLabelNodes<T extends HotspotGraphNode>(nodes: T[], maxLabels: number = 12): T[] {
  return [...nodes]
    .sort((left, right) =>
      right.labelPriority - left.labelPriority ||
      right.hubScore - left.hubScore ||
      left.address.localeCompare(right.address)
    )
    .slice(0, maxLabels)
}

export function placeHotspotLabels(
  nodes: ScreenNode[],
  canvasWidth: number,
  canvasHeight: number,
  maxLabels: number = 12
): PlacedLabel[] {
  const labels: PlacedLabel[] = []
  const selectedNodes = selectLabelNodes<ScreenNode>(nodes, maxLabels)

  for (const node of selectedNodes) {
    const label = formatAddress(node.address, 6, 4)
    const subLabel = `${node.txCount.toLocaleString()} tx`
    const width = Math.max((label.length * 7.1), (subLabel.length * 6.3)) + 12
    const height = 34
    const candidates = [
      { x: node.screenX - (width / 2), y: node.screenY - node.screenRadius - height - 8 },
      { x: node.screenX - (width / 2), y: node.screenY + node.screenRadius + 8 },
      { x: node.screenX + node.screenRadius + 8, y: node.screenY - (height / 2) },
      { x: node.screenX - node.screenRadius - width - 8, y: node.screenY - (height / 2) },
    ]

    for (const candidate of candidates) {
      const bounded = {
        x: Math.max(8, Math.min(canvasWidth - width - 8, candidate.x)),
        y: Math.max(8, Math.min(canvasHeight - height - 8, candidate.y)),
      }

      const overlaps = labels.some((placed) =>
        bounded.x < placed.x + placed.width &&
        bounded.x + width > placed.x &&
        bounded.y < placed.y + placed.height &&
        bounded.y + height > placed.y
      )

      if (!overlaps) {
        labels.push({
          address: node.address,
          label,
          subLabel,
          x: bounded.x,
          y: bounded.y,
          width,
          height,
        })
        break
      }
    }
  }

  return labels
}
