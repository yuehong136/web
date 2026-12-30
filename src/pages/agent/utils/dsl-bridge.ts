import type { AgentDsl, AgentGraph } from '@/types/agent'
import { AgentCanvasCategory, AgentCanvasType } from '@/types/agent'
import { serializeGraphToDsl } from '../operators'
import { normalizeLegacyChunkerDsl } from '../operators/legacy-chunker-migration'
import { stripDeepLKeys } from '../adapters/flow'
import {
  snapshotKind,
  buildPortableDsl,
  readSnapshot,
  snapshotFields,
  record,
  hasValidComponents,
} from '../version-dialog/snapshot'

/** Only local files may use a previous download layout. Never infer a
 * missing payload from a second, conflicting representation. */
function filePayload(file: Record<string, unknown>): Partial<AgentDsl> {
  if ('dsl' in file || 'schemaVersion' in file) {
    const payload = file.dsl
    if (
      file.schemaVersion !== '1.0' ||
      !record(payload) ||
      ['graph', 'nodes', 'edges', 'components'].some((key) => key in file) ||
      ['dsl', 'schemaVersion', 'nodes', 'edges'].some((key) => key in payload)
    )
      throw new Error('Invalid canvas file envelope')
    return payload as Partial<AgentDsl>
  }
  if ('nodes' in file || 'edges' in file) {
    const { nodes, edges = [], ...fields } = file
    if (
      'graph' in fields ||
      'components' in fields ||
      (Array.isArray(nodes) && !nodes.length && !('edges' in file))
    )
      throw new Error('Conflicting canvas layouts')
    return { ...fields, graph: { nodes, edges } as AgentGraph }
  }
  return file as Partial<AgentDsl>
}

/** Compare the executable links after the same operator migration used
 * by the graph reader. Retain operator-specific parameters from the file. */
function verifiedComponents(
  input: Partial<AgentDsl>,
  generated: AgentDsl['components'],
) {
  if (!hasValidComponents(input)) throw new Error('Invalid canvas components')
  const components = normalizeLegacyChunkerDsl({
    components: input.components,
  })?.components
  if (
    !components ||
    Object.keys(components).length !== Object.keys(generated).length ||
    Object.keys(components).length !==
      Object.keys(input.components ?? {}).length
  )
    throw new Error('Incomplete canvas components')
  for (const [id, component] of Object.entries(components)) {
    const expected = generated[id]
    if (
      !expected ||
      expected.obj.component_name !== component.obj.component_name ||
      expected.parent_id !== component.parent_id
    )
      throw new Error('Conflicting graph and components')
    for (const key of ['upstream', 'downstream'] as const) {
      const links = component[key]
      if (
        links.length !== expected[key].length ||
        expected[key].some((link) => !links.includes(link))
      )
        throw new Error('Conflicting canvas links')
    }
  }
  return components
}

// An explicit empty file represents a draft with no steps. Never pass
// it through the editor initializer, which would manufacture a Begin node.
// History still requires a real checkpoint before copy or restore.
function fileSnapshot(input: Partial<AgentDsl>) {
  const { graph, components } = input
  if (
    graph &&
    Array.isArray(graph.nodes) &&
    graph.nodes.length === 0 &&
    Array.isArray(graph.edges) &&
    graph.edges.length === 0 &&
    (components === undefined ||
      (record(components) && !Object.keys(components).length))
  )
    return snapshotFields(input, graph)
  return readSnapshot(input)
}

export function importDsl(file: unknown): {
  kind: AgentCanvasType
  dsl: AgentDsl
} {
  if (!record(file)) throw new Error('Invalid canvas JSON')
  const input = stripDeepLKeys(filePayload(file))
  const snapshot = fileSnapshot(input)
  if (!snapshot) throw new Error('Invalid canvas graph or components')
  const { graph } = snapshot
  const kind = snapshotKind(snapshot)
  if (!kind) throw new Error('Conflicting canvas start nodes')
  const category =
    kind === AgentCanvasType.PIPELINE
      ? AgentCanvasCategory.INGESTION
      : AgentCanvasCategory.AGENT
  if (file.canvas_category != null && file.canvas_category !== category)
    throw new Error('Conflicting canvas category')
  const dsl = serializeGraphToDsl({
    graph,
    baseDsl: { variables: snapshot.variables, globals: snapshot.globals },
  })
  if (input.components !== undefined) {
    if (!record(input.components)) throw new Error('Invalid canvas components')
    if (Object.keys(input.components).length) {
      dsl.components = verifiedComponents(input, dsl.components)
    }
  }
  return { kind, dsl }
}

export function exportDsl(dsl: AgentDsl): AgentDsl {
  const snapshot = fileSnapshot(dsl)
  if (!snapshot) throw new Error('Invalid canvas graph or components')
  return buildPortableDsl(snapshot)
}
