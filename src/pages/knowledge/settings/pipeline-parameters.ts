import { isRecord } from '@/components/knowledge/document-parser/draft'

export type NodeValues = Record<string, unknown>
export type PipelineValues = Record<string, NodeValues>
export type PipelineEdits = { pipelineId: string; patch: PipelineValues }

const operators = /^(parser|tokenchunker|extractor|tokenizer)(?:[:_]|$)/i
export const operatorName = (id: string) =>
  id.match(operators)?.[1]?.toLowerCase()

/** Keep pipeline component parameters out of the builtin parser draft. */
export function builtinSettings(config: NodeValues | undefined) {
  return Object.fromEntries(
    Object.entries(config ?? {}).filter(
      ([key]) => !key.includes(':') && !operatorName(key),
    ),
  )
}

/** Saved file families replace their entire counterpart in the canvas. */
export function pipelineSettings(dsl: unknown, stored: NodeValues | undefined) {
  const values: PipelineValues = {}
  const graph = isRecord(dsl) && isRecord(dsl.dsl) ? dsl.dsl : dsl
  const components =
    isRecord(graph) && isRecord(graph.components) ? graph.components : null
  for (const [id, entry] of Object.entries(components ?? stored ?? {})) {
    const name = operatorName(id)
    if (!name || !isRecord(entry)) continue
    const obj = components ? entry.obj : undefined
    if (
      components &&
      (!isRecord(obj) || String(obj.component_name).toLowerCase() !== name)
    )
      continue
    const params = isRecord(obj) && isRecord(obj.params) ? obj.params : {}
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
    values[id] = node
  }
  return values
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
