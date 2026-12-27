import { inferCanvasTypeFromGraph, resolveCanvasKind } from '@/lib/agent'
import { AgentCanvasType, type AgentTemplate } from '@/types/agent'

/** Agent or pipeline, preferring what the template's graph says. */
export function resolveTemplateKind(template: AgentTemplate) {
  const graphKind = inferCanvasTypeFromGraph(template.dsl?.graph)
  if (graphKind === AgentCanvasType.PIPELINE) return graphKind
  return resolveCanvasKind(template)
}
