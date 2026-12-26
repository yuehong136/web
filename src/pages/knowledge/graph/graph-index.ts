import type { KnowledgeGraph } from '@/types/api'
import type { GraphEdge, GraphNode, GraphSelection } from './types'

/** What the server sends at most: the highest-ranked entities and, among
 * them, the strongest relations. It does not say how many there are. */
const GRAPH_LIMITS = { nodes: 256, edges: 128 } as const

export interface EntityType {
  /** Empty for entities without one. */
  type: string
  count: number
}

export interface GraphIndex {
  nodes: ReadonlyMap<string, GraphNode>
  edges: ReadonlyMap<string, GraphEdge>
  /** Relations by entity, in the order the server ranked them. */
  relations: ReadonlyMap<string, readonly GraphEdge[]>
  /** The most common type first. */
  types: readonly EntityType[]
  /** The server cut the graph off, so no figure here is a total. */
  partial: boolean
}

export const isPartial = ({ nodes, edges }: KnowledgeGraph) =>
  nodes.length >= GRAPH_LIMITS.nodes || edges.length >= GRAPH_LIMITS.edges

export function indexGraph(data: KnowledgeGraph): GraphIndex {
  const nodes = new Map(data.nodes.map((node) => [node.id, node]))
  const edges = new Map(data.edges.map((edge) => [edge.id, edge]))
  const relations = new Map<string, GraphEdge[]>()
  for (const edge of data.edges)
    for (const id of new Set([edge.source, edge.target])) {
      const list = relations.get(id)
      if (list) list.push(edge)
      else relations.set(id, [edge])
    }
  return {
    nodes,
    edges,
    relations,
    types: countTypes(data.nodes),
    partial: isPartial(data),
  }
}

function countTypes(nodes: readonly GraphNode[]): EntityType[] {
  const counts = new Map<string, number>()
  for (const { type } of nodes) counts.set(type, (counts.get(type) ?? 0) + 1)
  return [...counts]
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count || (a.type < b.type ? -1 : 1))
}

export const degreeOf = (index: GraphIndex, id: string) =>
  index.relations.get(id)?.length ?? 0

export const otherEnd = (edge: GraphEdge, id: string) =>
  edge.source === id ? edge.target : edge.source

/** The selection with everything that stays lit around it. */
export function litBy(
  index: Pick<GraphIndex, 'edges' | 'relations'>,
  selection: GraphSelection,
): { nodes: Set<string>; edges: Set<string> } {
  if (selection.type === 'edge') {
    const edge = index.edges.get(selection.id)
    return {
      nodes: new Set(edge ? [edge.source, edge.target] : []),
      edges: new Set([selection.id]),
    }
  }
  const relations = index.relations.get(selection.id) ?? []
  return {
    nodes: new Set([
      selection.id,
      ...relations.map((edge) => otherEnd(edge, selection.id)),
    ]),
    edges: new Set(relations.map((edge) => edge.id)),
  }
}

const normalize = (text: string) =>
  text.normalize('NFKC').trim().toLocaleLowerCase()

/** Entities by name: those that start with the query first, then the best
 * connected. Every word has to occur. Without a query there are none. */
export function searchEntities(
  index: GraphIndex,
  query: string,
  limit: number,
): GraphNode[] {
  const phrase = normalize(query)
  if (!phrase) return []
  const terms = phrase.split(/\s+/)
  const rank = (name: string) =>
    name === phrase ? 0 : name.startsWith(phrase) ? 1 : 2
  return [...index.nodes.values()]
    .map((node) => ({ node, name: normalize(node.label) }))
    .filter(({ name }) => terms.every((term) => name.includes(term)))
    .sort(
      (a, b) =>
        rank(a.name) - rank(b.name) ||
        degreeOf(index, b.node.id) - degreeOf(index, a.node.id),
    )
    .slice(0, limit)
    .map(({ node }) => node)
}

/** Where someone without a name in mind can start. */
export const bestConnected = (index: GraphIndex, limit: number): GraphNode[] =>
  [...index.nodes.values()]
    .filter((node) => degreeOf(index, node.id) > 0)
    .sort((a, b) => degreeOf(index, b.id) - degreeOf(index, a.id))
    .slice(0, limit)
