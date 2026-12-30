import type { AgentGraphNode, AgentTemplate } from '@/types/agent'
import { templateModelRequirements } from './template-model-binding'
import { Operator } from '@/pages/agent/constant'
import { checkGraph } from '@/pages/agent/validation/graph-checks'

export interface TemplateStep {
  id: string
  operator: string
  name: string
  /** Tools an agent step can call. */
  tools: string[]
  /** Where the step stands on the canvas, in percent of its extent. */
  x: number
  y: number
}

type Form = Record<string, unknown>

const DECORATIVE = new Set<unknown>([
  Operator.Note,
  Operator.Placeholder,
  Operator.Tool,
  Operator.IterationStart,
  Operator.LoopStart,
])

const formOf = (node: AgentGraphNode) => (node.data.form ?? {}) as Form
const toolsOf = (form: Form) =>
  Array.isArray(form.tools) ? (form.tools as Form[]) : []
const lacksKey = (form: Form) => 'api_key' in form && !form.api_key

/**
 * What a template brings along, read from its canvas: the steps in the order
 * they are drawn, how they lead to each other, and what its author left for
 * the reader to fill in.
 */
export function templateContents(template: AgentTemplate) {
  const graph = template.dsl?.graph
  const nodes = graph?.nodes ?? []
  const byId = new Map(nodes.map((node) => [node.id, node]))
  // A step inside a container is placed from the container's corner.
  const centre = (node: AgentGraphNode) => {
    const parent = node.parentId ? byId.get(node.parentId) : undefined
    const width = node.measured?.width ?? node.width ?? 200
    const height = node.measured?.height ?? node.height ?? 80
    return {
      x: node.position.x + (parent?.position.x ?? 0) + width / 2,
      y: node.position.y + (parent?.position.y ?? 0) + height / 2,
    }
  }
  const drawn = nodes
    .filter((node) => !DECORATIVE.has(node.data.label))
    .map((node) => ({ node, ...centre(node) }))
    .sort((a, b) => a.x - b.x || a.y - b.y)
  const share = (values: number[]) => {
    const low = Math.min(...values)
    const extent = Math.max(...values) - low
    return (value: number) => (extent ? ((value - low) / extent) * 100 : 50)
  }
  const across = share(drawn.map(({ x }) => x))
  const down = share(drawn.map(({ y }) => y))
  const steps = drawn.map(({ node, x, y }): TemplateStep => ({
    id: node.id,
    operator: String(node.data.label),
    name: String(node.data.name ?? '').trim(),
    tools: toolsOf(formOf(node)).map((tool) =>
      String(tool.component_name ?? tool.name ?? ''),
    ),
    x: across(x),
    y: down(y),
  }))
  const known = new Map(steps.map((step) => [step.id, step]))
  const links = (graph?.edges ?? []).flatMap(({ source, target }) => {
    const from = known.get(source)
    const to = known.get(target)
    return from && to ? [{ from, to }] : []
  })

  const issues = template.dsl ? checkGraph(template.dsl) : []
  const named = (kind: string) => [
    ...new Set(
      issues.filter((issue) => issue.kind === kind).map(({ name }) => name),
    ),
  ]
  const keys = drawn.flatMap(({ node }) => [
    ...(lacksKey(formOf(node)) ? [String(node.data.label)] : []),
    ...toolsOf(formOf(node))
      .filter((tool) => lacksKey((tool.params ?? {}) as Form))
      .map((tool) => String(tool.component_name)),
  ])
  const requirements = templateModelRequirements(template.dsl)
  return {
    requirements,
    steps,
    links,
    needs: {
      models: requirements.reduce((total, need) => total + need.count, 0),
      datasets: named('noDataset'),
      keys: [...new Set(keys)],
    },
  }
}
