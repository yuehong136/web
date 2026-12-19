import { useCallback } from 'react'
import type { Node, Edge } from '@xyflow/react'
import useGraphStore from '../store'
import { canvasDeletion } from '../utils/delete-node'

export function useBeforeDelete() {
  const handleBeforeDelete = useCallback(
    async (params: { nodes: Node[]; edges: Edge[] }) => {
      const { nodes, edges } = useGraphStore.getState()
      return canvasDeletion(
        nodes,
        edges,
        params.nodes.map((node) => node.id),
        params.edges.map((edge) => edge.id),
      )
    },
    [],
  )
  return { handleBeforeDelete }
}
