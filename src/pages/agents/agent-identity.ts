import type { TFunction } from 'i18next'
import { isPipelineFlow } from '@/lib/agent-entry'
import {
  AgentCanvasType,
  COMPILATION_GROUP,
  type AgentFlow,
} from '@/types/agent'
import { isAgentKind } from './agent-list-params'
import {
  categoryLabelKey,
  isKnownCategory,
  normalizeCategoryKey,
} from './components/template-category-config'

type Kind = Pick<AgentFlow, 'canvas_type' | 'canvas_category'>

/** The label stored with an agent beside its kind, if it adds anything. */
export function storedLabel({ canvas_type: type }: Kind) {
  if (!type || isAgentKind(type)) return ''
  // Two of the categories say no more than the kind does.
  return isKnownCategory(type) && isAgentKind(normalizeCategoryKey(type))
    ? ''
    : type
}

/** What a type is called: a kind, a template category, or its own text. */
export function typeName(t: TFunction, type: string): string {
  if (type === COMPILATION_GROUP) return t('knowledge.compilation.group')
  if (isAgentKind(type))
    return t(
      type === AgentCanvasType.PIPELINE
        ? 'agents.kindPipeline'
        : 'agents.kindAgent',
    )
  return isKnownCategory(type)
    ? t(categoryLabelKey(normalizeCategoryKey(type)))
    : type
}

export function flowTypeName(t: TFunction, flow: Kind): string {
  const label = storedLabel(flow)
  const kind = typeName(
    t,
    isPipelineFlow(flow) ? AgentCanvasType.PIPELINE : AgentCanvasType.AGENT,
  )
  return label ? `${kind} · ${typeName(t, label)}` : kind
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
