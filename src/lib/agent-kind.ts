import { AgentCanvasCategory, AgentCanvasType } from '@/types/agent'

/**
 * The canvas category the API files an agent kind under. Kept apart from
 * `@/lib/agent`, which builds graphs with the editor's operators: the API
 * layer needs this mapping on every page that lists or runs an agent.
 */
export function resolveCanvasCategory(
  kind: AgentCanvasType | string | undefined,
): string {
  return kind === AgentCanvasType.PIPELINE
    ? AgentCanvasCategory.INGESTION
    : AgentCanvasCategory.AGENT
}
