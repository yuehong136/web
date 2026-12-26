import { Operator } from '../constant'
import type { IGraph } from '../types'

/** The graph without the node picker's stand-in: it is never saved as a
 * change, nor remembered as one. */
export function withoutPlaceholder({ nodes, edges }: IGraph): IGraph {
  const pickers = new Set(
    nodes.flatMap((node) =>
      node.data?.label === Operator.Placeholder ? [node.id] : [],
    ),
  )
  if (!pickers.size) return { nodes, edges }
  return {
    nodes: nodes.filter((node) => !pickers.has(node.id)),
    edges: edges.filter(
      (edge) => !pickers.has(edge.source) && !pickers.has(edge.target),
    ),
  }
}
