import type { Edge } from '@xyflow/react'
import { create } from 'zustand'
import type { INodeEvent } from '../hooks/use-node-loading'
import useGraphStore from '../store'

interface LastRun {
  running: boolean
  /** What each node reported, oldest first. */
  events: Readonly<Record<string, INodeEvent[]>>
  /** The ids of the edges the run went along. */
  taken: ReadonlySet<string>
}

/**
 * The run that belongs to the open canvas: under way, or finished. Read it by
 * node or edge id, so that an event renders only what it is about. Inputs and
 * outputs may be private: they stay in memory, and go with the run.
 */
export const useLastRun = create<LastRun>(() => ({
  running: false,
  events: {},
  taken: new Set(),
}))

/** The first event tells runs apart. */
let origin: INodeEvent | undefined
/** The graph the run started with; later edits are not part of it. */
let edges: Edge[] = []

export function clearLastRun() {
  origin = undefined
  edges = []
  useLastRun.setState(useLastRun.getInitialState(), true)
}

/** A node runs after the nodes before it. One that chooses (Switch,
 * Categorize) reports where it went on, as `_next`. */
function takenEdges(events: INodeEvent[]) {
  const started = new Set<string>()
  const chosen = new Map<string, unknown[]>()
  const taken = new Set<string>()
  for (const { event, data } of events) {
    const id = data.component_id
    if (!id) continue
    if (event === 'node_finished' && Array.isArray(data.outputs?._next))
      chosen.set(id, data.outputs._next)
    if (event !== 'node_started') continue
    for (const { id: edge, source, target } of edges)
      if (
        target === id &&
        started.has(source) &&
        (chosen.get(source)?.includes(target) ?? true)
      )
        taken.add(edge)
    started.add(id)
  }
  return taken
}

/** Takes over what the current run has reported so far; nothing after a reset
 * and before the first event of a new run. */
export function followRun(all: INodeEvent[], running: boolean) {
  if (all[0] !== origin) {
    clearLastRun()
    origin = all[0]
    edges = useGraphStore.getState().edges
  }
  if (!origin) return

  const previous = useLastRun.getState()
  const events: Record<string, INodeEvent[]> = {}
  for (const event of all) {
    const id = event.data.component_id
    if (id) (events[id] ??= []).push(event)
  }
  // Events are only ever added, so a node with as many of them is unchanged.
  for (const id of Object.keys(events)) {
    const known = previous.events[id]
    if (known?.length === events[id].length) events[id] = known
  }
  const taken = takenEdges(all)
  useLastRun.setState({
    running,
    events,
    taken: taken.size === previous.taken.size ? previous.taken : taken,
  })
}
