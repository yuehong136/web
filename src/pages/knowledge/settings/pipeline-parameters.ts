import { isRecord } from '@/components/knowledge/document-parser/draft'

export type NodeValues = Record<string, unknown>
export type PipelineValues = Record<string, NodeValues>
export type PipelineEdits = { pipelineId: string; patch: PipelineValues }

const operators = /^(parser|tokenchunker|extractor|tokenizer)(?:[:_]|$)/i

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

export type PipelineNode = { id: string; name: string; params: NodeValues }

/** Saved file families replace their entire counterpart in the canvas. */
export function pipelineNodes(dsl: unknown, stored: NodeValues | undefined) {
  const nodes: PipelineNode[] = []
  const graph = isRecord(dsl) && isRecord(dsl.dsl) ? dsl.dsl : dsl
  const components =
    isRecord(graph) && isRecord(graph.components) ? graph.components : null
  for (const [id, entry] of Object.entries(components ?? stored ?? {})) {
    if (!isRecord(entry)) continue
    const obj = components && isRecord(entry.obj) ? entry.obj : undefined
    // Imported graphs do not necessarily use the editor's Operator:ID convention.
    const name = components
      ? String(obj?.component_name ?? '').toLowerCase()
      : id.match(operators)?.[1]?.toLowerCase()
    if (
      !name ||
      !['parser', 'tokenchunker', 'extractor', 'tokenizer'].includes(name)
    )
      continue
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
    delete node.outputs
    delete node.setups
    nodes.push({ id, name, params: node })
  }
  return nodes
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
  value: number | boolean,
  original: number | boolean,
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
