import type { KnowledgeGraph } from '@/types/api'
import type { GraphEdge } from './types'

/** Extraction joins what it read about one thing in several places with this. */
const SEPARATOR = '<SEP>'

const listOf = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [value])
    .flatMap((item) => (typeof item === 'string' ? item.split(SEPARATOR) : []))
    .map((item) => item.trim())
    .filter(Boolean)

const unique = (items: string[]) => [...new Set(items)]

/** One paragraph for each place the entity or relation was described in. */
export const descriptionsOf = (properties: Record<string, unknown>) =>
  unique(listOf(properties.description))

/** The words that name a relation. Older graphs hold them in one string. */
export const keywordsOf = (properties: Record<string, unknown>) =>
  unique(
    listOf(properties.keywords)
      .flatMap((item) => item.split(/[,，、;；]/))
      .map((item) => item.trim())
      .filter(Boolean),
  )

/** `source_id` holds the documents an entity was found in, not the chunks. */
export const documentIdsOf = (properties: Record<string, unknown>) =>
  unique(listOf(properties.source_id))

/** Extraction stores types in capitals. As names they read better without;
 * short ones may be abbreviations. */
export const typeName = (type: string) =>
  type.length > 3 && type === type.toUpperCase()
    ? type
        .toLowerCase()
        .replace(/(^|[\s_-])\p{L}/gu, (start) => start.toUpperCase())
    : type

/** Extraction can leave an entity without a name. One that is called something
 * can be listed, found and told from an empty spot in the drawing. */
export const withNames = (
  data: KnowledgeGraph,
  unnamed: string,
): KnowledgeGraph =>
  data.nodes.every(({ label }) => label.trim())
    ? data
    : {
        ...data,
        nodes: data.nodes.map((node) =>
          node.label.trim() ? node : { ...node, label: unnamed },
        ),
      }

/** What a relation is called: its own name or, without one, its keywords. */
export const relationName = (edge: GraphEdge) =>
  edge.label || keywordsOf(edge.properties).join(' · ')

/**
 * Knowledge extraction stores its graph as undirected and orders the two ends
 * by name, so an arrow would claim something nobody read. The server says so.
 */
export const isDirected = (graph: KnowledgeGraph) => graph.directed !== false
