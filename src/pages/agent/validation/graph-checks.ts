import type { Edge } from '@xyflow/react'
import type { AgentDsl, AgentGraphNode } from '@/types/agent'
import {
  AgentDialogueMode,
  AgentStructuredOutputField,
  BeginId,
  Operator,
  RetrievalFrom,
} from '../constant'
import { getCodeNodeOutputs, type CodeOutputMap } from '../utils/code-outputs'

export interface GraphIssue {
  kind:
    | 'noReply'
    | 'unreachable'
    | 'noModel'
    | 'noDataset'
    | 'deletedNode'
    | 'deletedVariable'
  /** The node to open. A missing reply is reported where the agent's mode is
   * set: a task needs none. */
  nodeId: string
  name: string
  operator: string
  /** The agent tool the problem is in. */
  toolId?: string
  /** What is referred to and no longer exists. */
  missing?: string[]
}

type Form = Record<string, unknown>
type GraphNode = AgentGraphNode

const labelOf = (node?: GraphNode) => node?.data.label as Operator | undefined
const formOf = (node?: GraphNode) => (node?.data.form ?? {}) as Form
const isRecord = (value: unknown): value is Form =>
  !!value && typeof value === 'object' && !Array.isArray(value)
const keysOf = (value: unknown) => (isRecord(value) ? Object.keys(value) : [])
const filled = (value: unknown) => Array.isArray(value) && value.length > 0

const OPERATORS = new Set<string>(Object.values(Operator))
const ENTRIES = new Set<unknown>([Operator.Begin, Operator.File])
const REPLIES = new Set<unknown>([Operator.Message, Operator.A2UI])
const INNER_STARTS = new Set<unknown>([
  Operator.IterationStart,
  Operator.LoopStart,
])
/** Drawn on the canvas, but not a step of the run. */
const NOT_STEPS = new Set<unknown>([
  Operator.Note,
  Operator.Placeholder,
  Operator.Tool,
])
/** Fails without a model. An Extractor falls back to the default model. */
const NEEDS_MODEL = new Set<unknown>([
  Operator.Agent,
  Operator.Categorize,
  Operator.Browser,
  Operator.HTMLReport,
  Operator.RewriteQuestion,
  Operator.KeywordExtract,
  Operator.Relevant,
])

/** `next` lists what each node leads to; collects everything from `ids` on. */
function flood(ids: string[], next: Map<string, string[]>, seen: Set<string>) {
  const queue = ids.filter((id) => !seen.has(id))
  queue.forEach((id) => seen.add(id))
  for (const id of queue)
    for (const target of next.get(id) ?? [])
      if (!seen.has(target)) {
        seen.add(target)
        queue.push(target)
      }
}

/** The first node of every part that no path from the start leads to. */
function unreachableNodes(nodes: GraphNode[], edges: Edge[]) {
  const entries = nodes.filter((node) => ENTRIES.has(labelOf(node)))
  if (!entries.length) return []
  const next = new Map<string, string[]>()
  const link = (from: string, to: string) =>
    next.set(from, [...(next.get(from) ?? []), to])
  for (const { source, target } of edges) link(source, target)
  // A container starts its content at the inner start node.
  for (const node of nodes)
    if (node.parentId && INNER_STARTS.has(labelOf(node)))
      link(node.parentId, node.id)

  const seen = new Set<string>()
  flood(
    entries.map(({ id }) => id),
    next,
    seen,
  )
  const lost = nodes.filter(
    (node) => !seen.has(node.id) && !NOT_STEPS.has(labelOf(node)),
  )
  const led = new Set(
    lost.flatMap(({ id }) => (next.get(id) ?? []).filter((to) => to !== id)),
  )
  // A part that only runs in a circle has no first node; any will do.
  return [...lost.filter(({ id }) => !led.has(id)), ...lost].filter((node) => {
    if (seen.has(node.id)) return false
    flood([node.id], next, seen)
    return true
  })
}

/** Settings that are kept, but not used the way the node is set up. */
function unusedFields(label: unknown, form: Form): string[] {
  switch (label) {
    case Operator.Begin:
      return Object.keys(form)
    case Operator.Code:
      return ['script', 'outputs']
    case Operator.Iteration:
      return []
    case Operator.UserFillUp:
      return form.enable_tips === false ? ['tips', 'outputs'] : ['outputs']
    case Operator.StringTransform:
      return [form.method === 'split' ? 'script' : 'split_ref', 'outputs']
    default:
      return ['outputs']
  }
}

// As the server finds references in a text, and a field that is one.
const IN_TEXT = /\{([A-Za-z]+(?::\w+)?@[\w.-][\w@.-]*|env\.[\w.]+)\}/g
const WHOLE = /^\{*([A-Za-z]+(?::\w+)?@[\w.-][\w@.-]*|env\.[\w.]+)\}*$/

function collectReferences(value: unknown, found: Set<string>) {
  if (typeof value === 'string') {
    const whole = WHOLE.exec(value.trim())
    if (whole) found.add(whole[1])
    else
      for (const [, reference] of value.matchAll(IN_TEXT)) found.add(reference)
  } else if (Array.isArray(value)) {
    value.forEach((item) => collectReferences(item, found))
  } else if (isRecord(value)) {
    Object.values(value).forEach((item) => collectReferences(item, found))
  }
}

/**
 * The variables of a node whose author names them, or null for a node whose
 * outputs come with the product: a name this client does not know may still
 * be one the server has.
 */
function ownVariables(node: GraphNode): Set<string> | null {
  const form = formOf(node)
  const named = (list: unknown, key: string) =>
    Array.isArray(list)
      ? list.map((item) => String((item as Form | null)?.[key] ?? ''))
      : []
  const outputs = keysOf(form.outputs)
  switch (labelOf(node)) {
    case Operator.Begin:
      // A webhook hands on whatever its request carries.
      return form.mode === AgentDialogueMode.Webhook
        ? null
        : new Set([...keysOf(form.inputs), ...outputs])
    case Operator.UserFillUp:
      return new Set([...keysOf(form.inputs), ...outputs])
    case Operator.Code:
      return new Set(
        Object.keys(getCodeNodeOutputs(form.outputs as CodeOutputMap)),
      )
    case Operator.Iteration:
      return new Set(outputs)
    case Operator.Loop:
      return new Set([...named(form.loop_variables, 'variable'), ...outputs])
    case Operator.VariableAggregator:
      return new Set([...named(form.groups, 'group_name'), ...outputs])
    default:
      return null
  }
}

/** Whether the field an agent was asked to return is still in its schema. */
function hasStructuredField(node: GraphNode, path: string[]) {
  const schema = (formOf(node).outputs as Form | undefined)?.[
    AgentStructuredOutputField
  ]
  if (!isRecord(schema)) return false
  const [field] = path
  return (
    !field ||
    !isRecord(schema.properties) ||
    Object.hasOwn(schema.properties, field)
  )
}

function brokenReferences(
  node: GraphNode,
  byId: Map<string, GraphNode>,
  variables: Set<string> | null,
) {
  const form = formOf(node)
  const unused = unusedFields(labelOf(node), form)
  const found = new Set<string>()
  for (const [key, value] of Object.entries(form))
    if (!unused.includes(key)) collectReferences(value, found)

  const nodes = new Set<string>()
  const names = new Set<string>()
  for (const reference of found) {
    if (reference.startsWith('env.')) {
      const name = reference.slice(4)
      if (
        variables &&
        !variables.has(name) &&
        !variables.has(name.split('.')[0])
      )
        names.add(reference)
      continue
    }
    const at = reference.indexOf('@')
    const id = reference.slice(0, at)
    const source = byId.get(id)
    if (!source) {
      // Not every text with an @ in braces is meant as a reference.
      if (id === BeginId || OPERATORS.has(id.split(':')[0])) nodes.add(id)
      continue
    }
    const [name, ...path] = reference.slice(at + 1).split('.')
    if (name.startsWith('_')) continue
    const known = ownVariables(source)
    if (
      (known && !known.has(name)) ||
      (labelOf(source) === Operator.Agent &&
        name === AgentStructuredOutputField &&
        !hasStructuredField(source, path))
    )
      names.add(`${source.data.name}.${[name, ...path].join('.')}`)
  }
  return { nodes: [...nodes], names: [...names] }
}

const lacksDataset = (form: Form) =>
  form.retrieval_from !== RetrievalFrom.Memory && !filled(form.dataset_ids)

/** The conversation variables, or null when this canvas does not tell. */
function conversationVariables({
  variables,
  globals,
}: Pick<AgentDsl, 'variables' | 'globals'>) {
  if (!variables && !globals) return null
  return new Set([
    ...keysOf(variables),
    ...keysOf(globals).flatMap((key) =>
      key.startsWith('env.') ? [key.slice(4)] : [],
    ),
  ])
}

/**
 * What would go wrong in a run, read from the canvas alone: no model or
 * knowledge base is looked up, so a list that could not be loaded never shows
 * up as something missing. The findings are hints; the server decides what
 * can be published.
 */
export function checkGraph(
  dsl: Pick<AgentDsl, 'graph' | 'variables' | 'globals'>,
): GraphIssue[] {
  const { nodes = [], edges = [] } = dsl.graph ?? {}
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const variables = conversationVariables(dsl)
  const steps = nodes.filter((node) => !NOT_STEPS.has(labelOf(node)))
  const about = (node: GraphNode) => ({
    nodeId: node.id,
    name: String(node.data.name || node.data.label).trim(),
    operator: String(node.data.label),
  })
  const issues: GraphIssue[] = []

  const begin = nodes.find((node) => labelOf(node) === Operator.Begin)
  const mode = formOf(begin).mode
  // A task or a webhook may do its work without an answer.
  if (
    begin &&
    (!mode || mode === AgentDialogueMode.Conversational) &&
    !nodes.some((node) => REPLIES.has(labelOf(node)))
  )
    issues.push({ kind: 'noReply', ...about(begin) })

  for (const node of unreachableNodes(nodes, edges))
    issues.push({ kind: 'unreachable', ...about(node) })

  for (const node of steps)
    if (NEEDS_MODEL.has(labelOf(node)) && !formOf(node).llm_id)
      issues.push({ kind: 'noModel', ...about(node) })

  for (const node of steps) {
    const form = formOf(node)
    if (labelOf(node) === Operator.Retrieval && lacksDataset(form))
      issues.push({ kind: 'noDataset', ...about(node) })
    if (labelOf(node) !== Operator.Agent || !Array.isArray(form.tools)) continue
    for (const tool of form.tools as Form[]) {
      if (
        tool?.component_name !== Operator.Retrieval ||
        !lacksDataset((tool.params ?? {}) as Form)
      )
        continue
      const box = edges
        .filter(({ source }) => source === node.id)
        .map(({ target }) => byId.get(target))
        .find((target) => labelOf(target) === Operator.Tool)
      issues.push({
        kind: 'noDataset',
        ...about(node),
        ...(box &&
          typeof tool.id === 'string' &&
          tool.id && {
            nodeId: box.id,
            toolId: tool.id,
          }),
      })
    }
  }

  const references = steps.map((node) => ({
    node,
    ...brokenReferences(node, byId, variables),
  }))
  for (const { node, nodes: missing } of references)
    if (missing.length)
      issues.push({ kind: 'deletedNode', ...about(node), missing })
  for (const { node, names: missing } of references)
    if (missing.length)
      issues.push({ kind: 'deletedVariable', ...about(node), missing })
  return issues
}
