import { isRecord } from '@/components/knowledge/document-parser/draft'
import { pipelineSettings } from '../settings/pipeline-parameters'

export type TableColumnRole = 'indexing' | 'metadata' | 'both'
export type TableUploadConfig = {
  table_column_mode: 'auto' | 'manual'
  table_column_roles: Record<string, TableColumnRole>
}

export type TableUpload =
  | { kind: 'none' | 'builtin' | 'loading' }
  | { kind: 'error'; retry: () => void }
  | { kind: 'pipeline'; suffixes: string[] }

const supported = ['csv', 'tsv', 'xlsx']

/** A per-file mode can also activate old HTML parsers feeding a TableChunker directly. */
export function pipelineTableUpload(
  dsl: unknown,
  stored?: Record<string, unknown>,
): TableUpload {
  const graph = isRecord(dsl) && isRecord(dsl.dsl) ? dsl.dsl : dsl
  if (!isRecord(graph) || !isRecord(graph.components))
    throw new Error('Missing pipeline components')
  const components = graph.components
  const settings = pipelineSettings(graph, stored)
  let selected: Record<string, unknown> | undefined
  for (const [id, node] of Object.entries(components)) {
    if (
      !isRecord(node) ||
      !isRecord(node.obj) ||
      node.obj.component_name !== 'Parser'
    )
      continue
    // Imported graphs may use custom IDs outside the editor's Parser:* convention.
    const params =
      settings[id] ??
      pipelineSettings(
        { components: { Parser: node } },
        { Parser: stored?.[id] },
      ).Parser
    const sheet = params?.spreadsheet
    if (!isRecord(sheet)) continue
    const method = String(sheet.parse_method ?? '')
      .trim()
      .toLowerCase()
    if (['tcadp', 'tcadp_parser', 'tcadp parser'].includes(method)) continue
    const structured =
      sheet.output_format === 'json' &&
      (sheet.column_mode === 'auto' || sheet.column_mode === 'manual')
    if (!structured) {
      const next = node.downstream
      if (
        !Array.isArray(next) ||
        next.length !== 1 ||
        typeof next[0] !== 'string'
      )
        continue
      const target = components[next[0]]
      if (
        !isRecord(target) ||
        !isRecord(target.obj) ||
        target.obj.component_name !== 'TableChunker'
      )
        continue
    }
    // A flat file override applies to every eligible parser. Both runtimes
    // suppress the metadata projection if more than one parser would handle it.
    if (selected) return { kind: 'none' }
    selected = sheet
  }
  if (!selected) return { kind: 'none' }
  const configured = selected.suffix === undefined ? supported : selected.suffix
  const suffixes = Array.isArray(configured)
    ? supported.filter((ext) => configured.includes(ext))
    : []
  return suffixes.length ? { kind: 'pipeline', suffixes } : { kind: 'none' }
}

export function isTableFile(file: File, table: TableUpload) {
  if (table.kind === 'builtin') return /\.(csv|xlsx?)$/i.test(file.name)
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  return table.kind === 'pipeline' && table.suffixes.includes(ext)
}

// Retain a drop during the lookup. A pending TSV must be checked again before dispatch.
export function acceptsTsv(table: TableUpload) {
  return (
    table.kind === 'loading' ||
    table.kind === 'error' ||
    (table.kind === 'pipeline' && table.suffixes.includes('tsv'))
  )
}

export function needsTableLookup(file: File, table: TableUpload) {
  return (
    (table.kind === 'loading' || table.kind === 'error') &&
    /\.(csv|tsv|xlsx)$/i.test(file.name)
  )
}
