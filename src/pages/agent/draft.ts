import isEqual from 'lodash/isEqual.js'
import type { RefObject } from 'react'
import { create } from 'zustand'
import useGraphStore from './store'
import type { IGraph } from './types'
import { isIterationContainerNode } from './iteration-layout'
import { withoutPlaceholder } from './utils/placeholder'

/** The open canvas as the server has it. */
export type SavedGraph = IGraph & { id: string }
export type HydratedGraph = RefObject<SavedGraph | null>

/** Null until a graph has been read. Like the graph store there is one: every
 * save, wherever it starts, moves it. */
export const savedGraph: HydratedGraph = { current: null }

export type DraftPhase = 'saved' | 'unsaved' | 'saving' | 'failed'

interface AgentDraft {
  phase: DraftPhase
  /** When a save last succeeded since the canvas was opened. */
  savedAt?: number
  /** The name as typed, for as long as the server has another one. */
  title?: string
  /** The name of the newest save, until the page has read it back. */
  savedTitle?: string
}

export const useAgentDraft = create<AgentDraft>(() => ({ phase: 'saved' }))

export function resetDraft() {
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

/** Saves go out one at a time: an older graph must not land on a newer one.
 * Resolves to null when nothing was saved, because the request failed or the
 * store no longer holds this canvas. */
export function saveDraft<Result>(
  { id, title, nodes }: { id: string; title: string; nodes?: IGraph['nodes'] },
  send: () => Promise<Result>,
): Promise<Result | null> {
  const run = async () => {
    if (savedGraph.current?.id !== id) return null
    const live = useGraphStore.getState()
    const sent = { id, nodes: nodes ?? live.nodes, edges: live.edges }
    setPhase('saving')
    const result = await send().catch(() => null)
    // The canvas may have been closed in the meantime.
    if (savedGraph.current?.id !== id) return result
    if (!result) {
      setPhase('failed')
      return null
    }
    savedGraph.current = sent
    useAgentDraft.setState({
      phase: 'saved',
      savedAt: Date.now(),
      savedTitle: title,
      // A name left blank is not one to keep: the saved name comes back.
      ...([title, '', undefined].includes(draftTitle())
        ? { title: undefined }
        : {}),
    })
    trackDraft()
    return result
  }
  const turn = queue.then(run)
  queue = turn
  return turn
}
