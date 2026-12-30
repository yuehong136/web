import type {
  AgentCanvasType,
  AgentFlow,
  AgentGraph,
  AgentVersionSummary,
} from '@/types/agent'
import {
  buildInitialDsl as buildInitialDslFromOperators,
  buildInitialGraph as buildInitialGraphFromOperators,
  inferCanvasTypeFromGraph as inferCanvasTypeFromOperators,
} from '@/pages/agent/operators'
import { Operator } from '@/pages/agent/constant'
import { downloadDsl } from '@/pages/agent/utils/download-dsl'
import { resolveLocalizedText } from './agent-entry'

export {
  buildAgentCanvasPath,
  isPipelineFlow,
  resolveCanvasKind,
  resolveLocalizedText,
} from './agent-entry'
export { resolveCanvasCategory } from './agent-kind'

export function buildInitialGraph(kind: AgentCanvasType): AgentGraph {
  return buildInitialGraphFromOperators(kind)
}

export function buildInitialDsl(kind: AgentCanvasType) {
  return buildInitialDslFromOperators(kind)
}

export function inferCanvasTypeFromGraph(
  graph: AgentGraph | undefined,
): AgentCanvasType {
  return inferCanvasTypeFromOperators(graph)
}

const DECORATIVE_OPERATOR_NAMES = new Set<string>([
  Operator.Note,
  Operator.Placeholder,
])

export function countFlowNodes(
  flow: Pick<AgentFlow, 'dsl'> | null | undefined,
): number {
  if (!flow?.dsl) return 0

  const components = flow.dsl.components || {}
  const componentEntries = Object.values(components).filter((component) => {
    const name = component?.obj?.component_name
    return !!name && !DECORATIVE_OPERATOR_NAMES.has(name)
  })
  if (componentEntries.length > 0) {
    return componentEntries.length
  }

  const graphNodes = flow.dsl.graph?.nodes || []
  return graphNodes.filter((node) => {
    const label = node.data?.label
    return !label || !DECORATIVE_OPERATOR_NAMES.has(String(label))
  }).length
}

export function formatVersionLabel(
  version: AgentVersionSummary,
  fallback: string,
): string {
  return version.title || version.description || version.version_id || fallback
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-|-$/g, '')
}

export function downloadFlowJson(flow: AgentFlow): void {
  const title = resolveLocalizedText(flow.title, 'agent')
  const slug = slugify(title) || 'agent'
  const filename = `agent-${slug}-${flow.id.slice(0, 8)}.json`

  downloadDsl({ dsl: flow.dsl }, filename)
}
