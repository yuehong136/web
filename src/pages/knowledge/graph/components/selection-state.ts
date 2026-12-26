import type { KnowledgeGraph } from '@/types/api'
import type { GraphSelection } from '../types'

type Highlight = 'selected' | 'lit' | 'inactive'

interface Lit {
  nodes: ReadonlySet<string>
  edges: ReadonlySet<string>
}

/** The state of every entity and relation while one of them is selected. */
export function highlightsFor(
  data: KnowledgeGraph,
  selection: GraphSelection | null,
  lit: Lit | null,
): Map<string, Highlight> {
  const highlights = new Map<string, Highlight>()
  if (!selection || !lit) return highlights
  const mark = (type: GraphSelection['type'], id: string) =>
    highlights.set(
      id,
      selection.type === type && selection.id === id
        ? 'selected'
        : lit[`${type}s`].has(id)
          ? 'lit'
          : 'inactive',
    )
  data.nodes.forEach(({ id }) => mark('node', id))
  data.edges.forEach(({ id }) => mark('edge', id))
  return highlights
}

/**
 * What has to change to get from the current states to these. Hovering marks
 * elements `active` on its own; that mark comes last, so it shows on top.
 */
export function statePatch(
  ids: Iterable<string>,
  highlights: ReadonlyMap<string, Highlight>,
  statesOf: (id: string) => string[],
): Record<string, string[]> {
  const patch: Record<string, string[]> = {}
  for (const id of ids) {
    const highlight = highlights.get(id)
    const current = statesOf(id)
    const next = [
      ...(highlight ? [highlight] : []),
      ...current.filter((state) => state === 'active'),
    ]
    if (next.join() !== current.join()) patch[id] = next
  }
  return patch
}
