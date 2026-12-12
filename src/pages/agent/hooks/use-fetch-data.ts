import { useLayoutEffect, useRef, type RefObject } from 'react'
import { useParams } from 'react-router-dom'
import isEqual from 'lodash/isEqual'
import useGraphStore from '@/pages/agent/store'
import { useFetchAgent as useFetchAgentQuery } from '@/hooks/use-agent-query'
import { isPipelineFlow } from '@/lib/agent'
import { AgentCanvasType } from '@/types/agent'
import { useSetGraphInfo } from './use-set-graph'
import { deserializeDslToGraph } from '../operators'
import type { IFlow, IGraph } from '../types'

export type HydratedGraph = RefObject<(IGraph & { id: string }) | null>

// React Flow also updates selection and measurements while mounting a canvas.
function editableGraph({ nodes, edges }: IGraph) {
  return {
    nodes: nodes.map(({ id, type, parentId, position, data, style }) => ({
      id,
      type,
      parentId,
      position,
      data,
      style,
    })),
    edges: edges.map(
      ({ id, source, target, sourceHandle, targetHandle, data, type }) => ({
        id,
        source,
        target,
        sourceHandle,
        targetHandle,
        data,
        type,
      }),
    ),
  }
}

export const hasGraphEdits = (current: IGraph, baseline: IGraph) =>
  !isEqual(editableGraph(current), editableGraph(baseline))

// 获取Canvas详情的Hook
export const useFetchAgent = () => {
  const { agent, isLoading, refetch } = useFetchAgentQuery()
  return { data: agent as IFlow | undefined, loading: isLoading, refetch }
}

export const useFetchDataOnMount = () => {
  const { data, loading } = useFetchAgent()
  const setGraphInfo = useSetGraphInfo()
  const { id } = useParams()
  const hydrated = useRef<HydratedGraph['current']>(null)

  useLayoutEffect(
    () => () => {
      hydrated.current = null
      useGraphStore.setState(useGraphStore.getInitialState())
    },
    [id],
  )

  useLayoutEffect(() => {
    if (!data?.id || data.id !== id || !data.dsl) {
      return
    }

    const current = useGraphStore.getState()
    const previous = hydrated.current
    // A save invalidates detail while the editor may already contain a newer draft.
    if (previous?.id === data.id && hasGraphEdits(current, previous)) return

    setGraphInfo(
      deserializeDslToGraph(data.dsl, {
        canvasType: isPipelineFlow(data)
          ? AgentCanvasType.PIPELINE
          : AgentCanvasType.AGENT,
      }).graph,
    )
    const graph = useGraphStore.getState()
    hydrated.current = { id: data.id, nodes: graph.nodes, edges: graph.edges }
  }, [setGraphInfo, data, id])

  return {
    loading,
    flowDetail: data?.id === id && data?.dsl ? data : undefined,
    hydrated,
  }
}
