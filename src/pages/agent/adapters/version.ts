import type { AgentVersionSummary } from '@/types/agent'

export function adaptAgentVersionSummary(
  payload: AgentVersionSummary | undefined,
): AgentVersionSummary {
  const summary = { ...payload }
  // Some servers also include the full DSL in the timeline endpoint.
  // The editor reads it only via a scoped version-detail query.
  delete summary.dsl
  return {
    ...summary,
    // A display position is never an addressable checkpoint.
    id: payload?.id || payload?.version_id || '',
    title: payload?.title || payload?.description || payload?.version_id,
  }
}

export function adaptAgentVersionSummaries(
  payload: AgentVersionSummary[] | undefined,
): AgentVersionSummary[] {
  return (payload || []).map((item) => adaptAgentVersionSummary(item))
}
