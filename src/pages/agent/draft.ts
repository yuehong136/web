import isEqual from 'lodash/isEqual.js'
import type { RefObject } from 'react'
import { create } from 'zustand'
import { validSaveTime, type AgentSaveReceipt } from '@/api/agent-save'
import type { AgentDsl } from '@/types/agent'
import useGraphStore from './store'
import type { IGraph } from './types'
import { isIterationContainerNode } from './iteration-layout'
import { withoutPlaceholder } from './utils/placeholder'

/** The open canvas as the server has it. `dsl` holds the variables that go
 * with these nodes. */
export type SavedGraph = IGraph & { id: string; dsl?: AgentDsl }
export type HydratedGraph = RefObject<SavedGraph | null>

/** Null until a graph has been read. Like the graph store there is one: every
 * save, wherever it starts, moves it. */
export const savedGraph: HydratedGraph = { current: null }

export type DraftPhase = 'saved' | 'unsaved' | 'saving' | 'failed'

interface AgentDraft {
  phase: DraftPhase
  /** The save under way sends what the server has already, as a run does. */
  unchanged?: boolean
  /** When a save last succeeded since the canvas was opened. */
  savedAt?: number
  /** The name as typed, for as long as the server has another one. */
  title?: string
  /** The name of the newest save, until the page has read it back. */
  savedTitle?: string
  /** Counts how often another version took the place of the open canvas, which
   * starts over with it. */
  replaced?: number
}

export const useAgentDraft = create<AgentDraft>(() => ({ phase: 'saved' }))

/** Set when the canvas was opened with a copy from an earlier visit. The first
 * save makes sure that it stands on what the server has now. */
let catchUp: (() => Promise<void>) | undefined

export const openedFromCopy = () => !!catchUp

/** Nothing is sent before `read` has worked. Each save tries until it did. */
export function holdSaves(read: () => Promise<void>) {
  const attempt = async () => {
    await read()
    if (catchUp === attempt) catchUp = undefined
  }
  catchUp = attempt
}

let draftGeneration = 0

export function resetDraft() {
  draftGeneration++
  catchUp = undefined
  savedGraph.current = null
  useAgentDraft.setState(useAgentDraft.getInitialState(), true)
}

// React Flow also updates selection and measurements while mounting a canvas.
function editableGraph(graph: IGraph) {
  const { nodes, edges } = withoutPlaceholder(graph)
  return {
    nodes: nodes.map((node) => ({
      id: node.id,
      type: node.type,
      parentId: node.parentId,
      position: node.position,
      data: node.data,
      style: node.style,
      width: node.width,
      height: node.height,
    })),
    edges: edges.map(
      ({ id, source, target, sourceHandle, targetHandle, data, type }) => ({
        id,
        source,
        target,
        sourceHandle,
        targetHandle,
        data,
        type,
      }),
    ),
  }
}

export function hasGraphEdits(current: IGraph, baseline: IGraph) {
  const saved = new Map(baseline.nodes.map((node) => [node.id, node]))
  const nodes = current.nodes.map((node) => {
    const before = saved.get(node.id)
    // A container also grows by itself, which is no edit. Only a resize by
    // hand sets the flag.
    return before &&
      node.resizing === undefined &&
      isIterationContainerNode(node)
      ? { ...node, width: before.width, height: before.height }
      : node
  })
  return !isEqual(
    editableGraph({ nodes, edges: current.edges }),
    editableGraph(baseline),
  )
}

/** The typed name, when it is one that can be saved. */
export const draftTitle = () => useAgentDraft.getState().title?.trim()

export const isDraftDirty = (baseline = savedGraph.current) =>
  !!baseline &&
  (!!draftTitle() || hasGraphEdits(useGraphStore.getState(), baseline))

const setPhase = (phase: DraftPhase) => {
  if (useAgentDraft.getState().phase !== phase)
    useAgentDraft.setState({ phase })
}

/** Called when the graph or the name changes. */
export function trackDraft(baseline = savedGraph.current) {
  const { phase } = useAgentDraft.getState()
  if (phase === 'saving') return
  if (!isDraftDirty(baseline)) setPhase('saved')
  // A failure stays on screen until a save gets through.
  else if (phase !== 'failed') setPhase('unsaved')
}

/** `saved` is the name the server has now. */
export function renameDraft(title: string, saved: string) {
  useAgentDraft.setState({ title: title === saved ? undefined : title })
  trackDraft()
}

let queue: Promise<unknown> = Promise.resolve()

/** Settles once every save that has been asked for is answered. */
export const pendingSaves = () => queue

/** Whatever writes the canvas goes out one at a time: an older graph must not
 * land on a newer one. By its turn another canvas can be open, so `work` has
 * to look before it reads the graph. */
export function inTurn<Result>(work: () => Promise<Result>): Promise<Result> {
  const turn = queue.then(() => catchUp?.()).then(work)
  queue = turn.catch(() => undefined)
  return turn
}

/** Resolves to null when nothing was saved, because the request failed or the
 * store no longer holds this canvas. */
export function saveDraft<Result extends AgentSaveReceipt>(
  id: string,
  /** Called when it is this save's turn, so it sends the graph of then. */
  build: () => { title: string; dsl: AgentDsl },
  send: (built: { title: string; dsl: AgentDsl }) => Promise<Result>,
): Promise<Result | null> {
  const generation = draftGeneration
  const isOpen = () =>
    generation === draftGeneration && savedGraph.current?.id === id
  const begin = () =>
    useAgentDraft.setState({ phase: 'saving', unchanged: !isDraftDirty() })
  // No other save shows that this one is waiting.
  if (catchUp && isOpen()) begin()
  return inTurn(async () => {
    if (!isOpen()) return null
    const { nodes, edges } = useGraphStore.getState()
    begin()
    let built: ReturnType<typeof build> | undefined
    const sending = async () => {
      built = build()
      return send(built)
    }
    const result = await sending().catch(() => null)
    // The canvas may have been closed in the meantime.
    if (!isOpen()) return result
    if (!result || !validSaveTime(result.update_time) || !built) {
      setPhase('failed')
      return null
    }
    const { title, dsl } = built
    savedGraph.current = { id, nodes, edges, dsl }
    useAgentDraft.setState({
      phase: 'saved',
      savedAt: result.update_time,
      savedTitle: title,
      // A name left blank is not one to keep: the saved name comes back.
      ...([title, '', undefined].includes(draftTitle())
        ? { title: undefined }
        : {}),
    })
    trackDraft()
    return result
  }).catch(() => {
    // Nobody knows what the server has, so nothing was sent.
    if (isOpen()) setPhase('failed')
    return null
  })
}
