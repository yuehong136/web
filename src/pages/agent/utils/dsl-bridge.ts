import type { AgentDsl, AgentGraph } from '@/types/agent'
import { AgentCanvasCategory, AgentCanvasType } from '@/types/agent'
import {
  deserializeDslToGraph,
  inferCanvasTypeFromGraph,
  serializeGraphToDsl,
} from '../operators'

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === 'object' && !Array.isArray(value)
}

export function importDsl(file: unknown): {
  kind: AgentCanvasType
  dsl: AgentDsl
} {
  if (!isRecord(file)) throw new Error('Invalid canvas JSON')
  const source = isRecord(file.dsl) ? file.dsl : file
  // Older MultiRAG downloads and upstream graph-only files have different wrappers.
  const { nodes, edges, ...dslFields } = source
  const rawGraph =
    source.graph ?? (Array.isArray(nodes) ? { nodes, edges } : null)
  const components = isRecord(source.components)
    ? (source.components as AgentDsl['components'])
    : undefined
  if (rawGraph != null) {
    if (
      !isRecord(rawGraph) ||
      !Array.isArray(rawGraph.nodes) ||
      !rawGraph.nodes.every(
        (node) => isRecord(node) && typeof node.id === 'string',
      ) ||
      (rawGraph.edges !== undefined &&
        (!Array.isArray(rawGraph.edges) ||
          !rawGraph.edges.every(
            (edge) =>
              isRecord(edge) &&
              typeof edge.source === 'string' &&
              typeof edge.target === 'string',
          )))
    ) {
      throw new Error('Invalid canvas graph')
    }
  } else if (!components || Object.keys(components).length === 0) {
    throw new Error('Missing canvas graph or components')
  }

  const input = dslFields as Partial<AgentDsl>
  const graph = rawGraph
    ? ({
        nodes: rawGraph.nodes,
        edges: rawGraph.edges ?? [],
      } as AgentGraph)
    : undefined
  // Load through the same migration path used when an editor opens saved DSL.
  const restored =
    graph && !graph.nodes.length && !graph.edges.length
      ? graph
      : deserializeDslToGraph({ ...input, graph }).graph
  const kind =
    file.canvas_type === AgentCanvasType.PIPELINE ||
    file.canvas_category === AgentCanvasCategory.INGESTION
      ? AgentCanvasType.PIPELINE
      : inferCanvasTypeFromGraph(restored)
  const dsl = serializeGraphToDsl({ graph: restored, baseDsl: input })
  if (components && Object.keys(components).length > 0) {
    dsl.components = components
  }
  return { kind, dsl }
}

const credentialFields = new Set([
  'api_key',
  'password',
  'secret',
  'token_value',
])

/** Sort object keys and clear credentials from both graph forms and components. */
export function exportDsl(dsl: AgentDsl): AgentDsl {
  const sanitize = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(sanitize)
    if (!isRecord(value) || Object.getPrototypeOf(value) !== Object.prototype) {
      return value
    }
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [
          key,
          credentialFields.has(key) && typeof value[key] === 'string'
            ? ''
            : sanitize(value[key]),
        ]),
    )
  }
  return sanitize(dsl) as AgentDsl
}
