import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import isEqual from 'lodash/isEqual.js'
import { agentVersionListQueryOptions } from '@/hooks/use-agent-query'
import type { AgentFlow } from '@/types/agent'
import { adaptAgentFlow } from '../adapters'
import { hasGraphEdits } from '../draft'

/** One of the two copies, in the form both have after they were read. */
const read = (flow: AgentFlow, dsl: unknown) => {
  const plain = JSON.parse(JSON.stringify(dsl)) as unknown
  const { graph, components, globals, variables } = adaptAgentFlow({
    ...flow,
    dsl: plain,
  }).dsl
  // The system variables belong to a run.
  const own = Object.entries(globals ?? {}).filter(
    ([key]) => !key.startsWith('sys.'),
  )
  return { graph, rest: [components, Object.fromEntries(own), variables] }
}

const isSame = (flow: AgentFlow, published: unknown) => {
  const [draft, live] = [read(flow, flow.dsl), read(flow, published)]
  return (
    !!draft.graph &&
    !!live.graph &&
    isEqual(draft.rest, live.rest) &&
    !hasGraphEdits(draft.graph, live.graph)
  )
}

/**
 * The server takes the published mark away with every save, also with the one
 * that starts a test run and changes nothing. The mark is put back here for as
 * long as the saved draft is the published version. That version comes from
 * what the page has read anyway; without it the mark stays off.
 */
export function usePublishedMark<Flow extends AgentFlow>(
  flow: Flow | undefined,
): Flow | undefined {
  const [seen, setSeen] = useState<Flow>()
  if (flow?.release && flow !== seen) setSeen(flow)
  const versions = useQuery({
    ...agentVersionListQueryOptions(flow?.id ?? ''),
    // The page has asked for them already. This only looks at the answer.
    enabled: false,
  }).data

  return useMemo(() => {
    const at = flow?.last_publish_time
    if (!flow || flow.release || !at) return flow
    const published =
      seen?.id === flow.id && seen.last_publish_time === at
        ? seen
        : versions?.find((item) => item.release && item.update_time === at)
    return published?.dsl && isSame(flow, published.dsl)
      ? { ...flow, release: true }
      : flow
  }, [flow, seen, versions])
}
