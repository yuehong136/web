import type { KnowledgeGraph } from '@/types/api'
import type { TypeShape } from './components/graph-node-colors'
import { relationName } from './graph-text'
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

const sizeOf = (properties: Record<string, unknown>) => {
  const rank = Number(properties.rank ?? properties.weight) || 1
  return Math.min(24 + rank * 4, 72)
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
  const baseNodes = data.nodes.map((node, index) => {
    const shape = shapeOf(node.type)
    return {
      id: node.id,
      type: shape,
      style: { ...positions[index] },
      data: {
        label: node.label,
        entityType: node.type,
        size: sizeOf(node.properties) * OPTICAL_SIZE[shape],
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
