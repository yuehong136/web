import type { AgentDsl, AgentVersionSummary } from '@/types/agent'
import { Operator } from '../constant'
import { parseDslPayload } from './flow'

const STARTS = new Set<unknown>([Operator.Begin, Operator.File])

/**
 * Nothing is on the canvas but what an editor starts with. That is also how an
 * agent looks that lost its canvas: a pipeline is then drawn with its first
 * Parser, which the server knows nothing of.
 */
export function isBlankCanvas(dsl: AgentDsl | undefined) {
  const components = Object.values(dsl?.components ?? {})
  const nodes = dsl?.graph?.nodes
  return Array.isArray(nodes)
    ? nodes.every(
        (node) =>
          STARTS.has(node?.data?.label) ||
          (node?.id === 'Parser:initial' && !components.length),
      )
    : components.every((item) => STARTS.has(item?.obj?.component_name))
}

export function adaptAgentVersionSummary(
  payload: AgentVersionSummary | undefined,
): AgentVersionSummary {
  const summary = { ...payload }
  const dsl = parseDslPayload(summary.dsl as AgentDsl | undefined)
  // Some servers also include the full DSL in the timeline endpoint.
  // A version is opened with a query of its own.
  delete summary.dsl
  return {
    ...summary,
    // A display position is never an addressable checkpoint.
    id: payload?.id || payload?.version_id || '',
    title: payload?.title || payload?.description || payload?.version_id,
    ...(dsl && isBlankCanvas(dsl) ? { empty: true } : {}),
  }
}

export function adaptAgentVersionSummaries(
  payload: AgentVersionSummary[] | undefined,
): AgentVersionSummary[] {
  // Newest first. The editor compares its draft with the published one.
  const published = payload?.find(({ release }) => release)
  return (payload || []).map((item) => ({
    ...adaptAgentVersionSummary(item),
    ...(item === published ? { dsl: item.dsl } : {}),
  }))
}
