import type { KnowledgeGraph } from '@/types/api'
import type { GraphSelection } from './types'

/**
 * The graph as G6 gets to see it. Extraction uses names as IDs, and G6 keeps
 * what it draws in plain objects by ID, where an entity called "constructor"
 * or "__proto__" finds something else. So in there each one goes by a number.
 */
export function numberElements(data: KnowledgeGraph) {
  const nodes = new Map(data.nodes.map(({ id }, i) => [id, `node-${i}`]))
  const edges = new Map(data.edges.map(({ id }, i) => [id, `edge-${i}`]))
  const ids = new Map(
    [...nodes, ...edges].map(([id, number]) => [number, id] as const),
  )
  return {
    data: {
      ...data,
      nodes: data.nodes.map((node) => ({ ...node, id: nodes.get(node.id)! })),
      edges: data.edges.map((edge) => ({
        ...edge,
        id: edges.get(edge.id)!,
        source: nodes.get(edge.source)!,
        target: nodes.get(edge.target)!,
      })),
    } satisfies KnowledgeGraph,
    numbered: ({ type, id }: GraphSelection): GraphSelection => ({
      type,
      id: (type === 'node' ? nodes : edges).get(id) ?? '',
    }),
    idOf: (number: string) => ids.get(number) ?? '',
  }
}

export type NumberedGraph = ReturnType<typeof numberElements>
