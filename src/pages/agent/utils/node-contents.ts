import type { RAGFlowNodeType } from '../types'

let source: RAGFlowNodeType[] | undefined
let contents: RAGFlowNodeType[] = []

/**
 * The graph's nodes for readers of their configuration. The array is replaced
 * when a node is added, removed, re-parented or its data changes, and stays
 * the same while nodes are dragged, measured or selected. The positions and
 * sizes in it may therefore be out of date: read those from `state.nodes`.
 *
 * Same idea as xyflow's `useNodesData`, for every node of the graph store.
 */
export function selectNodeContents({ nodes }: { nodes: RAGFlowNodeType[] }) {
  if (nodes === source) return contents
  source = nodes
  const unchanged =
    nodes.length === contents.length &&
    nodes.every((node, index) => {
      const known = contents[index]
      return (
        node === known ||
        (node.id === known.id &&
          node.data === known.data &&
          node.parentId === known.parentId)
      )
    })
  if (!unchanged) contents = nodes
  return contents
}
