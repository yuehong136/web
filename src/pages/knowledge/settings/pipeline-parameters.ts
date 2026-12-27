import isEqual from 'lodash/isEqual'
import { isRecord } from '@/components/knowledge/document-parser/draft'

export type NodeValues = Record<string, unknown>
export type PipelineValues = Record<string, NodeValues>
export type PipelineEdits = { pipelineId: string; patch: PipelineValues }

const operators =
  /^(parser|tokenchunker|titlechunker|extractor|tokenizer)(?:[:_]|$)/i

export const pipelineOperators = {
  parser: 'Parser',
  tokenchunker: 'TokenChunker',
  titlechunker: 'TitleChunker',
  extractor: 'Extractor',
  tokenizer: 'Tokenizer',
} as const

type PipelineOperator = keyof typeof pipelineOperators

function isOperator(name: string | undefined): name is PipelineOperator {
  return !!name && Object.hasOwn(pipelineOperators, name)
}

/** The executable graph may have branches and custom IDs. Retain disconnected
 * and cyclic components once each, without following a malformed edge forever. */
function orderedEntries(components: NodeValues, graph: unknown) {
  const ids = Object.keys(components)
  const children = new Map(ids.map((id) => [id, new Set<string>()]))
  const indegree = new Map(ids.map((id) => [id, 0]))
  const link = (from: unknown, to: unknown) => {
    if (typeof from !== 'string' || typeof to !== 'string') return
    const next = children.get(from)
    if (!next || !indegree.has(to) || next.has(to)) return
    next.add(to)
    indegree.set(to, (indegree.get(to) ?? 0) + 1)
  }
  for (const [id, node] of Object.entries(components)) {
    if (!isRecord(node)) continue
    if (Array.isArray(node.downstream))
      node.downstream.forEach((target) => link(id, target))
    if (Array.isArray(node.upstream))
      node.upstream.forEach((source) => link(source, id))
  }
  if (isRecord(graph) && Array.isArray(graph.edges)) {
    for (const edge of graph.edges) {
      if (isRecord(edge)) link(edge.source, edge.target)
    }
  }
  const ordered = ids.filter((id) => !indegree.get(id))
  for (const id of ordered) {
    for (const child of children.get(id) ?? []) {
      const count = (indegree.get(child) ?? 0) - 1
      indegree.set(child, count)
      if (!count) ordered.push(child)
    }
  }
  return [...ordered, ...ids.filter((id) => indegree.get(id))].map(
    (id) => [id, components[id]] as const,
  )
}

/** A pipeline can have arbitrary node IDs. Only carry known builtin fields across modes. */
export function builtinSettings(
  config: NodeValues | undefined,
  builtinFields?: object,
) {
  return Object.fromEntries(
    Object.entries(config ?? {}).filter(([key]) =>
      builtinFields
        ? Object.hasOwn(builtinFields, key)
        : !key.includes(':') && !operators.test(key),
    ),
  )
}

export type PipelineNode = {
  id: string
  name: PipelineOperator
  params: NodeValues
  writable?: ReadonlySet<string>
}

/** Saved file families replace their entire counterpart in the canvas. */
export function pipelineNodes(
  dsl: unknown,
  stored: NodeValues | undefined,
  builtinId?: string,
) {
  const nodes: PipelineNode[] = []
  const graph = isRecord(dsl) && isRecord(dsl.dsl) ? dsl.dsl : dsl
  const components =
    isRecord(graph) && isRecord(graph.components) ? graph.components : null
  const entries = components
    ? orderedEntries(components, isRecord(graph) ? graph.graph : undefined)
    : Object.entries(stored ?? {})
  for (const [id, entry] of entries) {
    if (
      !isRecord(entry) ||
      ['File', 'Begin', '__proto__', 'prototype', 'constructor'].includes(id)
    )
      continue
    const obj = components && isRecord(entry.obj) ? entry.obj : undefined
    // Imported graphs do not necessarily use the editor's Operator:ID convention.
    const name = components
      ? String(obj?.component_name ?? '').toLowerCase()
      : id.match(operators)?.[1]?.toLowerCase()
    if (!isOperator(name)) continue
    const params = isRecord(obj?.params) ? obj.params : {}
    const saved = stored?.[id]
    const node = {
      ...(name === 'parser' && isRecord(params.setups) ? params.setups : {}),
      ...params,
      ...(name === 'parser' && isRecord(saved) && isRecord(saved.setups)
        ? saved.setups
        : {}),
      ...(isRecord(saved) ? saved : {}),
    }
    // Go uses the flat values of historical documents when applying the builtin graph.
    if (builtinId && stored) {
      const aliases =
        name === 'tokenchunker'
          ? {
              chunk_token_num: 'chunk_token_size',
              overlapped_percent: 'overlapped_percent',
              table_context_size: 'table_context_size',
              image_context_size: 'image_context_size',
            }
          : id === 'Extractor:AutoExtractDefault'
            ? {
                auto_keywords: 'auto_keywords',
                auto_questions: 'auto_questions',
              }
            : {}
      for (const [key, field] of Object.entries(aliases)) {
        if (field && Object.hasOwn(stored, key)) node[field] = stored[key]
      }
    }
    delete node.outputs
    if (name === 'parser') delete node.setups
    const item: PipelineNode = { id, name, params: node }
    if (builtinId) {
      // Mirror Go's FilterPipelineParams and BuiltinDocumentDSL. A key that
      // survives only in an old snapshot is not necessarily executable.
      const writable = new Set(Object.keys(params))
      if (name === 'parser' && isRecord(params.setups))
        Object.keys(params.setups).forEach((family) => writable.add(family))
      writable.delete('outputs')
      writable.delete('setups')
      if (name === 'extractor') writable.delete('llm_id')
      if (
        name === 'tokenchunker' &&
        ['naive', 'general'].includes(builtinId) &&
        hasChildSettings(stored)
      )
        writable.delete('children_delimiters')
      item.writable = writable
    }
    nodes.push(item)
  }
  return nodes
}

function hasChildSettings(config?: NodeValues) {
  const nested = config?.parent_child
  return (
    typeof config?.enable_children === 'boolean' ||
    typeof config?.children_delimiter === 'string' ||
    (isRecord(nested) &&
      (typeof nested.use_parent_child === 'boolean' ||
        typeof nested.children_delimiter === 'string'))
  )
}

export function pipelineSettings(dsl: unknown, stored: NodeValues | undefined) {
  return Object.fromEntries(
    pipelineNodes(dsl, stored).map(({ id, params }) => [id, params]),
  )
}

/** A PUT carries only changed fields. The backend merges these with its locked snapshot. */
export function changePipelineSetting(
  draft: PipelineEdits | undefined,
  pipelineId: string,
  id: string,
  family: string | undefined,
  field: string,
  value: number | boolean | string,
  original: number | boolean | string,
): PipelineEdits | undefined {
  const patch = draft?.pipelineId === pipelineId ? { ...draft.patch } : {}
  const node = { ...patch[id] }
  const nested = family && node[family]
  const fields = family ? { ...(isRecord(nested) ? nested : {}) } : node
  if (value === original) delete fields[field]
  else fields[field] = value
  if (family) {
    if (Object.keys(fields).length) node[family] = fields
    else delete node[family]
  }
  if (Object.keys(node).length) patch[id] = node
  else delete patch[id]
  return Object.keys(patch).length ? { pipelineId, patch } : undefined
}

/** Merge the pending edits into a node for display. Arrays replace entire lists. */
export function nodeDraft(
  params: NodeValues,
  patch: NodeValues = {},
): NodeValues {
  const result = { ...params }
  for (const [key, value] of Object.entries(patch)) {
    if (['__proto__', 'prototype', 'constructor'].includes(key)) continue
    const current = params[key]
    result[key] =
      isRecord(current) && isRecord(value) ? nodeDraft(current, value) : value
  }
  return result
}

/** Compare normalized values, so opening a form never persists editor defaults. */
function editedFields(original: NodeValues, draft: NodeValues): NodeValues {
  const changes: NodeValues = {}
  for (const [key, value] of Object.entries(draft)) {
    const previous = original[key]
    if (
      ['__proto__', 'prototype', 'constructor'].includes(key) ||
      value === undefined ||
      isEqual(previous, value)
    )
      continue
    if (isRecord(previous) && isRecord(value)) {
      const fields = editedFields(previous, value)
      if (Object.keys(fields).length) changes[key] = fields
    } else changes[key] = value
  }
  return changes
}

export function readOnlyChanges(
  node: PipelineNode,
  initial: NodeValues,
  next: NodeValues,
) {
  const { writable } = node
  if (!writable) return []
  return Object.keys(editedFields(initial, next)).filter(
    (key) => !writable.has(key),
  )
}

export function updateOperator(
  edits: PipelineEdits | undefined,
  pipelineId: string,
  node: PipelineNode,
  initial: NodeValues,
  next: NodeValues,
): PipelineEdits | undefined {
  const patch = edits?.pipelineId === pipelineId ? { ...edits.patch } : {}
  const delta = editedFields(initial, next)
  delete delta.outputs
  if (!Object.keys(delta).length)
    return edits?.pipelineId === pipelineId ? edits : undefined
  const values = nodeDraft(patch[node.id] ?? {}, delta)
  const changed = editedFields(node.params, values)
  if (Object.keys(changed).length) patch[node.id] = changed
  else delete patch[node.id]
  return Object.keys(patch).length ? { pipelineId, patch } : undefined
}
