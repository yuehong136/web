import { useLayoutEffect } from 'react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import isEqual from 'lodash/isEqual.js'
import { useParams } from 'react-router-dom'
import useGraphStore from '@/pages/agent/store'
import {
  agentDetailQueryOptions,
  agentQueryKeys,
  useFetchAgent as useFetchAgentQuery,
} from '@/hooks/use-agent-query'
import { isPipelineFlow } from '@/lib/agent'
import { AgentCanvasType, type AgentDsl, type AgentFlow } from '@/types/agent'
import { adaptAgentFlow } from '../adapters/flow'
import { usePublishedMark } from './use-published-mark'
import { setGraphInfo } from './use-set-graph'
import { deserializeDslToGraph } from '../operators'
import { hydrateHistory } from '../history/graph-history'
import {
  hasGraphEdits,
  holdSaves,
  openedFromCopy,
  resetDraft,
  savedGraph,
  trackDraft,
  useAgentDraft,
} from '../draft'
import type { IFlow, IGraph } from '../types'
import { rebaseGraph } from '../utils/rebase-graph'

// 获取Canvas详情的Hook
export const useFetchAgent = () => {
  const { agent, isLoading, refetch } = useFetchAgentQuery()
  return { data: agent as IFlow | undefined, loading: isLoading, refetch }
}

/** Whether the server has other nodes than this page read or sent. Reading
 * spells out defaults, so both are read in the same way. */
function hasOtherNodes(flow: AgentFlow, own: AgentDsl) {
  const read = (dsl: AgentDsl) =>
    adaptAgentFlow({ ...flow, dsl: JSON.stringify(dsl) }).dsl.graph as IGraph
  return hasGraphEdits(read(flow.dsl), read(own))
}

/** Puts an agent as the server has it on the canvas. `another`: it is not the
 * one that was open here. `edit` changes the canvas once more, for edits that
 * are still to be saved. */
export function openGraph(
  flow: AgentFlow,
  another: boolean,
  edit?: (saved: IGraph) => IGraph,
) {
  const { dsl } = flow
  hydrateHistory(() => {
    setGraphInfo(
      deserializeDslToGraph(dsl, {
        canvasType: isPipelineFlow(flow)
          ? AgentCanvasType.PIPELINE
          : AgentCanvasType.AGENT,
      }).graph,
    )
    const { nodes, edges } = useGraphStore.getState()
    savedGraph.current = { id: flow.id, nodes, edges, dsl }
    if (edit) useGraphStore.setState(edit({ nodes, edges }))
  }, another)
  // What was read can spell out defaults that the sent graph left open, such
  // as the type of a new edge. That is no edit.
  trackDraft()
}

/** The page takes over what the server has. Edits are kept. */
function receive(client: QueryClient, flow: AgentFlow) {
  // This read is newer than the save whose name was standing in for it.
  useAgentDraft.setState({ savedTitle: undefined })
  const { nodes, edges } = useGraphStore.getState()
  const previous = savedGraph.current
  const own = previous?.id === flow.id ? previous.dsl : undefined
  // Another tab saved or restored a canvas with other variables.
  const otherVariables = !!own && !isEqual(own.variables, flow.dsl.variables)
  // A save invalidates detail while the editor may already contain a newer draft.
  if (previous && own && hasGraphEdits({ nodes, edges }, previous)) {
    if (openedFromCopy()) {
      // Edited before the page knew better: the edits go on top.
      if (hasOtherNodes(flow, own)) {
        openGraph(flow, true, (saved) =>
          rebaseGraph({ nodes, edges }, previous, saved),
        )
      } else {
        savedGraph.current = { ...previous, dsl: flow.dsl }
      }
    } else if (otherVariables) {
      // The next save must not send these nodes with those variables.
      client.setQueryData<AgentFlow>(agentQueryKeys.detail(flow.id), {
        ...flow,
        // Neither canvas any more, so not the published one either.
        release: false,
        dsl: { ...flow.dsl, variables: own.variables, globals: own.globals },
      })
    }
    return
  }

  // A step back, or a form that is still open, must not mix the two either.
  openGraph(flow, !own || otherVariables || hasOtherNodes(flow, own))
}

/** The route asks for the agent while the page loads, and the answer can be
 * there first. A canvas that stays open gets older than this. */
const JUST_READ_MS = 2_000

/** The cache can hold the agent from an earlier visit. The page shows that one
 * at once, but whatever it sends has to build on what the server has now. */
function holdOldCopy(client: QueryClient, id: string) {
  const options = agentDetailQueryOptions(id)
  const { queryKey } = options
  const copy = client.getQueryState(queryKey)
  if (
    copy?.fetchStatus === 'idle' &&
    // A rename in the list makes the time new, but not the canvas.
    !copy.isInvalidated &&
    Date.now() - copy.dataUpdatedAt < JUST_READ_MS
  )
    return
  holdSaves(async () => {
    const now = client.getQueryState(queryKey)
    if (
      now?.status !== 'success' ||
      now.fetchStatus !== 'idle' ||
      now.dataUpdatedAt === copy?.dataUpdatedAt
    ) {
      // A read that is waiting for its next try, or for a connection, would
      // keep the save waiting as well. This one works or fails.
      await client.cancelQueries({ queryKey, exact: true })
      await client.query({
        ...options,
        staleTime: 0,
        retry: false,
        networkMode: 'always',
      })
    }
    // The page may not have been drawn with the answer yet.
    const flow = client.getQueryData(queryKey)
    const { current } = savedGraph
    if (flow && current?.id === id && current.dsl !== flow.dsl)
      receive(client, flow)
  })
}

export const useFetchDataOnMount = () => {
  const { data, loading } = useFetchAgent()
  const client = useQueryClient()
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

    if (savedGraph.current?.id !== id) holdOldCopy(client, id)
    receive(client, data)
  }, [client, data, id])

  const flowDetail = usePublishedMark(
    data?.id === id && data?.dsl ? data : undefined,
  )
  return {
    loading,
    flowDetail,
    hydrated: savedGraph,
  }
}
