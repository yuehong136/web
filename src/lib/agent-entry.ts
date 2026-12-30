import type { AgentFlow, LocalizedText } from '@/types/agent'
import { AgentCanvasCategory, AgentCanvasType } from '@/types/agent'

/*
 * What an agent is called and where it opens. Kept apart from `@/lib/agent`,
 * which builds graphs with the editor's operators: the command palette lists
 * agents on pages that never load the editor.
 */

export function resolveLocalizedText(
  value: LocalizedText | null | undefined,
  fallback = '未命名',
  locale = 'zh',
): string {
  if (!value) {
    return fallback
  }

  if (typeof value === 'string') {
    return value || fallback
  }

  const [language = locale] = locale.split('-')
  return (
    value[locale] ||
    value[language] ||
    value.en ||
    value.zh ||
    Object.values(value).find(Boolean) ||
    fallback
  )
}

/**
 * Whether the agent is the reader's own. Only its owner can change an agent,
 * so this also says who may, and who edited it last. Undefined while either
 * side is unknown.
 */
export function isOwnAgent(
  flow: Pick<AgentFlow, 'user_id' | 'tenant_id'>,
  userId?: string,
) {
  const owner = flow.user_id || flow.tenant_id
  return owner && userId ? owner === userId : undefined
}

export function isPipelineFlow(
  flow?: Pick<AgentFlow, 'canvas_type' | 'canvas_category'> | null,
) {
  if (!flow) {
    return false
  }

  return (
    flow.canvas_type === AgentCanvasType.PIPELINE ||
    flow.canvas_category === AgentCanvasCategory.INGESTION
  )
}

function isPipelineRouteKind(
  value?:
    | Pick<AgentFlow, 'canvas_type' | 'canvas_category'>
    | AgentCanvasType
    | string
    | null,
) {
  if (!value) {
    return false
  }

  if (typeof value === 'string') {
    return (
      value === AgentCanvasType.PIPELINE ||
      value === AgentCanvasCategory.INGESTION
    )
  }

  return isPipelineFlow(value)
}

export function resolveCanvasKind(
  value?:
    | Pick<AgentFlow, 'canvas_type' | 'canvas_category'>
    | AgentCanvasType
    | string
    | null,
): AgentCanvasType {
  return isPipelineRouteKind(value)
    ? AgentCanvasType.PIPELINE
    : AgentCanvasType.AGENT
}

export function buildAgentCanvasPath(
  id: string,
  flowOrKind?:
    | Pick<AgentFlow, 'canvas_type' | 'canvas_category'>
    | AgentCanvasType
    | string
    | null,
) {
  if (!isPipelineRouteKind(flowOrKind)) {
    return `/agent/${id}`
  }

  const searchParams = new URLSearchParams({
    category: AgentCanvasCategory.INGESTION,
  })

  return `/agent/${id}?${searchParams.toString()}`
}
