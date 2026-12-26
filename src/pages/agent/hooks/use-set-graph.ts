import { useCallback } from 'react'
import isEqual from 'lodash/isEqual'
import omit from 'lodash/omit'
import pick from 'lodash/pick'
import useGraphStore from '../store'
import type { IGraph, RAGFlowNodeType } from '../types'

export const useSetGraphInfo = () => {
  const setGraphInfo = useCallback((graph: IGraph) => {
    const { nodes: savedNodes = [], edges = [] } = graph
    const live = new Map(
      useGraphStore.getState().nodes.map((node) => [node.id, node]),
    )
    // What is selected, and which sizes were changed since the canvas was
    // opened, is as it is now. The flags that were saved are a leftover.
    const nodes = savedNodes.map((node) => {
      const current = live.get(node.id)
      return {
        ...omit(node, current ? ['resizing', 'selected'] : ['resizing']),
        ...pick(current, ['resizing', 'selected']),
      } as RAGFlowNodeType
    })
    const processedEdges = edges.map((edge) => ({
      ...edge,
      type: edge.type || 'buttonEdge',
    }))

    const currentState = useGraphStore.getState()
    const { setEdges, setNodes } = currentState
    const currentNodes = currentState.nodes
    const currentEdges = currentState.edges

    if (isEqual(currentNodes, nodes) && isEqual(currentEdges, processedEdges)) {
      return
    }

    setNodes(nodes)
    setEdges(processedEdges)
  }, [])

  return setGraphInfo
}
