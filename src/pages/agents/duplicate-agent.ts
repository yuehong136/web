import { agentAPI } from '@/api/agent'
import { APIError } from '@/api/client-types'
import { AgentCanvasCategory } from '@/types/agent'

export async function duplicateAgent(
  id: string,
  title: string,
  owner: string,
  currentOwner: () => string | undefined,
) {
  const [source, { readSnapshot, privateCopy }] = await Promise.all([
    agentAPI.fetchAgent(id),
    import('@/pages/agent/version-dialog/snapshot'),
  ])
  const snapshot = readSnapshot(source?.dsl)
  if (
    !owner ||
    source?.id !== id ||
    source.user_id !== owner ||
    currentOwner() !== owner ||
    !snapshot ||
    (source.canvas_category !== AgentCanvasCategory.AGENT &&
      source.canvas_category !== AgentCanvasCategory.INGESTION)
  ) {
    throw new APIError(403, 'INVALID_COPY_SOURCE', 'Invalid copy source')
  }
  return agentAPI.createAgentCopy(
    title,
    privateCopy(snapshot, source.canvas_category),
    source,
  )
}
