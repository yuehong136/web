import isEqual from 'lodash/isEqual'
import { hasGraphEdits } from '../draft'
import { cleanConfig, record, type Snapshot } from './snapshot'
import type { AgentGraphNode } from '@/types/agent'

// Labels and a small set of numeric controls are the complete presentation
// boundary. Neither raw parameter names nor free-form values reach the diff.
const groups = {
  prompt: ['prompts', 'prompt', 'user_prompt', 'sys_prompt', 'system_prompt'],
  message: ['content', 'prologue', 'body_template'],
  model: ['llm_id', 'model_id', 'rerank_id', 'model'],
  sources: ['dataset_ids', 'kb_ids', 'memory_ids', 'retrieval_from'],
  tools: ['tools', 'mcp'],
  inputs: ['inputs'],
  outputs: ['outputs'],
  conditions: ['items', 'conditions', 'cases', 'category_description'],
  memory: ['message_history_window_size', 'structured_memory'],
  temperature: ['temperature'],
  topK: ['top_k'],
  topN: ['top_n'],
  threshold: ['similarity_threshold'],
  maxTokens: ['max_tokens'],
  timeout: ['timeout'],
} as const
export type Setting = keyof typeof groups | 'name' | 'kind' | 'parent' | 'other'
export type SettingChange = { field: Setting; before?: number; after?: number }
const numbers = new Set<Setting>([
  'temperature',
  'topK',
  'topN',
  'threshold',
  'maxTokens',
  'timeout',
])
const fieldNames = new Map<string, Setting>()
for (const [group, keys] of Object.entries(groups)) {
  for (const key of keys) fieldNames.set(key, group as Setting)
}

/** Whether putting `version` back would change anything, down to where the
 * nodes stand and what the comparison hides. */
export const sameCanvas = (current: Snapshot, version: Snapshot) =>
  !hasGraphEdits(current.graph, version.graph) &&
  isEqual(current.variables, version.variables) &&
  isEqual(current.globals, version.globals)

function compareNode(from: AgentGraphNode, to: AgentGraphNode) {
  const changes = new Map<Setting, SettingChange>()
  function mark(field: Setting, before?: unknown, after?: unknown) {
    const numeric =
      numbers.has(field) &&
      typeof before === 'number' &&
      typeof after === 'number' &&
      Number.isFinite(before) &&
      Number.isFinite(after)
    changes.set(field, numeric ? { field, before, after } : { field })
  }
  if (from.data.name !== to.data.name) mark('name')
  if (from.data.label !== to.data.label) mark('kind')
  if (from.parentId !== to.parentId) mark('parent')
  const a = cleanConfig(from.data.form)
  const b = cleanConfig(to.data.form)
  if (record(a) && record(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)])
    for (const key of keys) {
      if (!isEqual(a[key], b[key]))
        mark(fieldNames.get(key) ?? 'other', a[key], b[key])
    }
  } else if (!isEqual(a, b)) mark('other')
  return Array.from(changes.values())
}

type Link = { source: string; target: string }
// Multiple branches may connect the same pair. Compare the multiset of
// ports before deciding whether a link moved, appeared, or disappeared.
function linkIndex(value: Snapshot, names: Map<string, AgentGraphNode>) {
  const edges = new Map<string, { link: Link; ports: Map<string, number> }>()
  for (const { source, target, sourceHandle, targetHandle } of value.graph
    .edges) {
    const key = JSON.stringify([source, target])
    const port = JSON.stringify([sourceHandle || null, targetHandle || null])
    const pair = edges.get(key) ?? {
      link: {
        source: names.get(source)!.data.name,
        target: names.get(target)!.data.name,
      },
      ports: new Map<string, number>(),
    }
    pair.ports.set(port, (pair.ports.get(port) ?? 0) + 1)
    edges.set(key, pair)
  }
  return edges
}

function unmatched(a?: Map<string, number>, b?: Map<string, number>) {
  let count = 0
  for (const [port, n] of a ?? []) count += Math.max(0, n - (b?.get(port) ?? 0))
  return count
}

function compareLinks(
  before: ReturnType<typeof linkIndex>,
  after: ReturnType<typeof linkIndex>,
) {
  const connected: Link[] = [],
    disconnected: Link[] = [],
    rerouted: Link[] = []
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    const a = before.get(key)
    const b = after.get(key)
    const removed = unmatched(a?.ports, b?.ports)
    const added = unmatched(b?.ports, a?.ports)
    for (let i = 0; i < Math.min(added, removed); i++) rerouted.push(b!.link)
    for (let i = removed; i < added; i++) connected.push(b!.link)
    for (let i = added; i < removed; i++) disconnected.push(a!.link)
  }
  return { connected, disconnected, rerouted }
}

/** Stable node identity and directed endpoints, independent of order,
 * React Flow IDs on edges, selection, layout, viewports, and run state. */
export function compareSnapshots(from: Snapshot, to: Snapshot) {
  const before = new Map(from.graph.nodes.map((node) => [node.id, node]))
  const after = new Map(to.graph.nodes.map((node) => [node.id, node]))
  const beforeLinks = linkIndex(from, before)
  const afterLinks = linkIndex(to, after)
  const added: string[] = []
  const removed: string[] = []
  const changed: {
    name: string
    previousName?: string
    fields: SettingChange[]
  }[] = []
  for (const [key, node] of after) {
    const old = before.get(key)
    if (!old) added.push(node.data.name)
    else {
      const fields = compareNode(old, node)
      if (fields.length)
        changed.push({
          name: node.data.name,
          ...(old.data.name !== node.data.name
            ? { previousName: old.data.name }
            : {}),
          fields,
        })
    }
  }
  for (const [key, node] of before)
    if (!after.has(key)) removed.push(node.data.name)
  return {
    added,
    removed,
    changed,
    variables:
      !isEqual(from.variables, to.variables) ||
      !isEqual(from.globals, to.globals),
    ...compareLinks(beforeLinks, afterLinks),
  }
}
export type Changes = ReturnType<typeof compareSnapshots>
