import { hasGraphEdits } from '../draft'
import type { IGraph } from '../types'

/** `theirs`, with what was added, changed or removed between `base` and `mine`
 * done to it as well. What both changed stays as in `mine`. */
function rebase<Item extends { id: string }>(
  mine: Item[],
  base: Item[],
  theirs: Item[],
  differs: (item: Item, before: Item) => boolean,
) {
  const own = new Map(mine.map((item) => [item.id, item]))
  const before = new Map(base.map((item) => [item.id, item]))
  const known = new Set(theirs.map(({ id }) => id))
  const edited = (id: string) => {
    const [now, then] = [own.get(id), before.get(id)]
    return now && then ? differs(now, then) : now !== then
  }
  return [
    ...theirs.flatMap((item) =>
      edited(item.id) ? (own.get(item.id) ?? []) : item,
    ),
    ...mine.filter(({ id }) => !known.has(id) && edited(id)),
  ]
}

/** Carries the edits made since `base` over to a newer graph. */
export function rebaseGraph(
  mine: IGraph,
  base: IGraph,
  theirs: IGraph,
): IGraph {
  const nodes = rebase(mine.nodes, base.nodes, theirs.nodes, (node, before) =>
    hasGraphEdits({ nodes: [node], edges: [] }, { nodes: [before], edges: [] }),
  )
  const edges = rebase(mine.edges, base.edges, theirs.edges, (edge, before) =>
    hasGraphEdits({ nodes: [], edges: [edge] }, { nodes: [], edges: [before] }),
  )
  // One side can have removed what the other one built on.
  const all = new Set(nodes.map(({ id }) => id))
  const kept = nodes.filter(({ parentId }) => !parentId || all.has(parentId))
  const ids = new Set(kept.map(({ id }) => id))
  return {
    nodes: kept,
    edges: edges.filter(
      ({ source, target }) => ids.has(source) && ids.has(target),
    ),
  }
}
