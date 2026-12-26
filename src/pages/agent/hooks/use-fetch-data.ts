import { useLayoutEffect } from 'react'
import { useParams } from 'react-router-dom'
import useGraphStore from '@/pages/agent/store'
import { useFetchAgent as useFetchAgentQuery } from '@/hooks/use-agent-query'
import { isPipelineFlow } from '@/lib/agent'
import { AgentCanvasType } from '@/types/agent'
import { useSetGraphInfo } from './use-set-graph'
import { deserializeDslToGraph } from '../operators'
import { hydrateHistory } from '../history/graph-history'
import {
  hasGraphEdits,
  resetDraft,
  savedGraph,
  trackDraft,
  useAgentDraft,
} from '../draft'
import type { IFlow } from '../types'

// 获取Canvas详情的Hook
export const useFetchAgent = () => {
  const { agent, isLoading, refetch } = useFetchAgentQuery()
  return { data: agent as IFlow | undefined, loading: isLoading, refetch }
}

export const useFetchDataOnMount = () => {
  const { data, loading } = useFetchAgent()
  const setGraphInfo = useSetGraphInfo()
  const { id } = useParams()

  useLayoutEffect(
    () => () => {
      resetDraft()
      useGraphStore.setState(useGraphStore.getInitialState())
    },
    [id],
  )

  useLayoutEffect(() => {
    if (!data?.id || data.id !== id || !data.dsl) {
      return
    }

    // This read is newer than the save whose name was standing in for it.
    useAgentDraft.setState({ savedTitle: undefined })
    const current = useGraphStore.getState()
    const previous = savedGraph.current
    // A save invalidates detail while the editor may already contain a newer draft.
    if (previous?.id === data.id && hasGraphEdits(current, previous)) return

    hydrateHistory(() =>
      setGraphInfo(
        deserializeDslToGraph(data.dsl, {
          canvasType: isPipelineFlow(data)
            ? AgentCanvasType.PIPELINE
            : AgentCanvasType.AGENT,
        }).graph,
      ),
    )
    const graph = useGraphStore.getState()
    savedGraph.current = { id: data.id, nodes: graph.nodes, edges: graph.edges }
    // What was read can spell out defaults that the sent graph left open, such
    // as the type of a new edge. That is no edit.
    trackDraft()
  }, [setGraphInfo, data, id])

  return {
    loading,
    flowDetail: data?.id === id && data?.dsl ? data : undefined,
    hydrated: savedGraph,
  }
}
