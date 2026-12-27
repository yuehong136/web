import type { KnowledgeGraph } from '@/types/api'
import type { TypeShape } from './components/graph-node-colors'
import { descriptionsOf, relationName } from './graph-text'
import { LayoutMode } from './types'
import { buildCombosFromCommunities, spreadInitialPositions } from './utils'

/** Shapes of the same size do not look the same size. */
const OPTICAL_SIZE: Record<TypeShape, number> = {
  circle: 1,
  diamond: 1.15,
  rect: 0.88,
  hexagon: 1.05,
  triangle: 1.1,
  star: 1.25,
}

const weightOf = ({ weight }: Record<string, unknown>) =>
  typeof weight === 'number' && Number.isFinite(weight) && weight > 0
    ? weight
    : 0

function sizeOf(properties: Record<string, unknown>, maxWeight: number) {
  // A wiki page's weight counts outgoing links. Scale within this graph so
  // pages with many links don't all hit the cap used for knowledge graph rank.
  if (properties.rank == null && maxWeight > 0)
    return 24 + 48 * (weightOf(properties) / maxWeight)
  const rank = Number(properties.rank)
  return Number.isFinite(rank) && rank > 0 ? Math.min(24 + rank * 4, 72) : 28
}

export function buildGraphRenderData(
  data: KnowledgeGraph,
  layoutMode: LayoutMode,
  shapeOf: (type: string) => TypeShape,
) {
  const positions = spreadInitialPositions(
    data.nodes.length,
    data.nodes.map((node) => node.label).join('\u001f'),
  )
  const maxWeight = data.nodes.reduce(
    (max, node) => Math.max(max, weightOf(node.properties)),
    0,
  )
  const baseNodes = data.nodes.map((node, index) => {
    const shape = shapeOf(node.type)
    return {
      id: node.id,
      type: shape,
      style: { ...positions[index] },
      data: {
        label: node.label,
        entityType: node.type,
        description: descriptionsOf(node.properties)[0],
        size: sizeOf(node.properties, maxWeight) * OPTICAL_SIZE[shape],
        communities: node.properties?.communities,
      },
    }
  })

  const edges = data.edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    data: {
      label: relationName(edge),
      weight: edge.properties?.weight ?? 1,
    },
  }))

  if (layoutMode === LayoutMode.COMBO) {
    const { nodes, combos } = buildCombosFromCommunities(baseNodes)
    return { nodes, edges, combos }
  }

  return { nodes: baseNodes, edges }
}
