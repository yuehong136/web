import { getOutgoers, type Connection, type Edge } from '@xyflow/react'
import { useCallback } from 'react'
import { Operator, RestrictedUpstreamMap } from '../constant'
import { useIsPipeline } from './use-is-pipeline'
import type { RAGFlowNodeType } from '../types'
import {
  hasValidHandleDirection,
  violatesPipelineSingleConnection,
} from '../utils/connection-handles'
import useGraphStore from '../store'

function isSameNodeChild(connection: Connection | Edge) {
  const { getParentIdById } = useGraphStore.getState()
  const sourceParentId = getParentIdById(connection.source)
  const targetParentId = getParentIdById(connection.target)
  if (sourceParentId || targetParentId) {
    return sourceParentId === targetParentId
  }
  return true
}

function hasNoCanvasCycle(connection: Connection | Edge) {
  const { edges, nodes } = useGraphStore.getState()
  const target = nodes.find((node) => node.id === connection.target)
  const hasCycle = (node: RAGFlowNodeType, visited = new Set<string>()) => {
    if (visited.has(node.id)) return false

    visited.add(node.id)

    for (const outgoer of getOutgoers(node, nodes, edges)) {
      if (outgoer.id === connection.source) return true
      if (hasCycle(outgoer, visited)) return true
    }
    return false
  }

  if (target?.id === connection.source) return false

  return target ? !hasCycle(target) : false
}

/** The check runs while a connection is dragged and reads the graph then. */
export const useValidateConnection = () => {
  const isPipeline = useIsPipeline()

  return useCallback(
    (connection: Connection | Edge) => {
      const { getOperatorTypeFromId, hasDownstreamNode, hasUpstreamNode } =
        useGraphStore.getState()
      const isSelfConnected = connection.target === connection.source
      const violatesPipelineSingleLine = violatesPipelineSingleConnection({
        isPipeline,
        sourceHasDownstreamConnection: hasDownstreamNode(connection.source),
        targetHasUpstreamConnection: hasUpstreamNode(connection.target),
      })

      return (
        !isSelfConnected &&
        hasValidHandleDirection(connection) &&
        !violatesPipelineSingleLine &&
        RestrictedUpstreamMap[
          getOperatorTypeFromId(connection.source) as Operator
        ]?.every((x) => x !== getOperatorTypeFromId(connection.target)) &&
        isSameNodeChild(connection) &&
        hasNoCanvasCycle(connection)
      )
    },
    [isPipeline],
  )
}
