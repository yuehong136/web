import { useMemo, useState } from 'react'
import type { KnowledgeGraph } from '@/types/api'
import { indexGraph, type GraphIndex } from './graph-index'
import type { GraphSelection } from './types'

const holds = (index: GraphIndex, { type, id }: GraphSelection) =>
  type === 'node' ? index.nodes.has(id) : index.edges.has(id)

/** The types that have to be shown to see a selection. */
const typesOf = (index: GraphIndex, { type, id }: GraphSelection) => {
  const edge = index.edges.get(id)
  const ends = type === 'node' ? [id] : edge ? [edge.source, edge.target] : []
  return ends.map((end) => index.nodes.get(end)?.type ?? '')
}

/**
 * What is selected, how one got there and which types are shown. The graph,
 * the list, the search and the details all work on this one state.
 */
export function useGraphExplorer(data: KnowledgeGraph) {
  const index = useMemo(() => indexGraph(data), [data])
  const [place, setPlace] = useState<{
    selection: GraphSelection | null
    trail: GraphSelection[]
  }>({ selection: null, trail: [] })
  const [hidden, setHiddenTypes] = useState<ReadonlySet<string>>(new Set())
  // A refreshed graph may no longer have all of these, nor the selection.
  const hiddenTypes = useMemo(() => {
    const left = index.types.filter(({ type }) => hidden.has(type))
    return left.length === hidden.size
      ? hidden
      : new Set(left.map(({ type }) => type))
  }, [index, hidden])
  const selection =
    place.selection && holds(index, place.selection) ? place.selection : null

  const go = (next: GraphSelection, trail: GraphSelection[]) => {
    // Something selected is always shown, however it was reached.
    const types = typesOf(index, next)
    if (types.some((type) => hiddenTypes.has(type)))
      setHiddenTypes(
        new Set([...hiddenTypes].filter((type) => !types.includes(type))),
      )
    setPlace({ selection: next, trail })
  }

  const select = (type: GraphSelection['type'], id: string) => {
    const next = { type, id }
    if (!holds(index, next)) return
    const again = selection?.type === type && selection.id === id
    go(next, selection && !again ? [...place.trail, selection] : place.trail)
  }

  const clear = () => setPlace({ selection: null, trail: [] })

  const hide = (types: ReadonlySet<string>) => {
    setHiddenTypes(types)
    if (selection && typesOf(index, selection).some((type) => types.has(type)))
      clear()
  }

  // Entities that a refresh has taken out of the graph are skipped.
  const trail = place.trail.filter((step) => holds(index, step))
  const previous = trail.at(-1)

  return {
    index,
    selection,
    hiddenTypes,
    selectNode: (id: string) => select('node', id),
    selectEdge: (id: string) => select('edge', id),
    back: previous && (() => go({ ...previous }, trail.slice(0, -1))),
    clear,
    toggleType: (type: string) => {
      const types = new Set(hiddenTypes)
      if (!types.delete(type)) types.add(type)
      hide(types)
    },
    showAllTypes: () => hide(new Set()),
    hideAllTypes: () => hide(new Set(index.types.map(({ type }) => type))),
  }
}
