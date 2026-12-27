import type { Edge } from '@xyflow/react'
import isEqual from 'lodash/isEqual.js'
import omit from 'lodash/omit.js'
import { create } from 'zustand'
import { NodeHandleId } from '../constant'
import useGraphStore from '../store'
import type { IGraph, RAGFlowNodeType } from '../types'
import { getAgentNodeMCP, getAgentNodeTools } from '../utils'
import { withoutPlaceholder } from '../utils/placeholder'

/**
 * Undo and redo for the canvas. The graph store is watched from outside: a
 * change that follows user input becomes a step, whichever code wrote it. A
 * change without input (a form filling in defaults as it opens, a layout
 * effect) was made by the app, so it is folded into the current state.
 */

/** What a step remembers. Selection, measurements and drag flags are not
 * edits: they stay as they are on the live canvas. */
const NODE_FIELDS = [
  'id',
  'type',
  'parentId',
  'extent',
  'position',
  'data',
  'style',
  'width',
  'height',
] as const satisfies readonly (keyof RAGFlowNodeType)[]
const EDGE_FIELDS = [
  'id',
  'type',
  'source',
  'target',
  'sourceHandle',
  'targetHandle',
  'data',
] as const satisfies readonly (keyof Edge)[]

const STEP_LIMIT = 50
/** A longer pause while typing, or while nudging a node, starts a new step. */
const PAUSE_MS = 1000

interface HistoryState {
  canUndo: boolean
  canRedo: boolean
  /** Counts how often undo or redo replaced a node's configuration, so an
   * open form can start over from the restored values. */
  restored: Record<string, number>
}

const initialState: HistoryState = {
  canUndo: false,
  canRedo: false,
  restored: {},
}

/** Read by the undo buttons and the open form. The canvas must not subscribe. */
export const useHistoryState = create<HistoryState>(() => initialState)

let past: IGraph[] = []
let present: IGraph | null = null
let future: IGraph[] = []
/** The newest step, for as long as another change may belong to it. */
let latest: { input: number; group?: string; at: number } | null = null
/** Counts user input; `settled` is the input whose effects have played out. */
let input = 0
let settled = 0
let composing = false
let gesture = false
let paused = false

function sameFields<Item extends object>(
  a: Item,
  b: Item,
  fields: readonly (keyof Item)[],
) {
  return a === b || fields.every((field) => isEqual(a[field], b[field]))
}

const sameNode = (a: RAGFlowNodeType, b: RAGFlowNodeType) =>
  sameFields(a, b, NODE_FIELDS)
const sameEdge = (a: Edge, b: Edge) => sameFields(a, b, EDGE_FIELDS)

/** `items` with every unchanged one swapped for the object already in
 * `known`, or `known` itself when nothing changed. Steps then share objects. */
function reuse<Item extends { id: string }>(
  items: Item[],
  known: Item[],
  same: (a: Item, b: Item) => boolean,
) {
  const byId = new Map(known.map((item) => [item.id, item]))
  const next = items.map((item) => {
    const match = byId.get(item.id)
    return match && same(item, match) ? match : item
  })
  return next.length === known.length &&
    next.every((item, index) => item === known[index])
    ? known
    : next
}

/** The nodes that changed between two states holding the same nodes and edges. */
function changedPairs(from: IGraph, to: IGraph) {
  if (
    from.edges !== to.edges ||
    from.nodes.length !== to.nodes.length ||
    from.nodes.some((node, index) => node.id !== to.nodes[index].id)
  )
    return null
  return to.nodes.flatMap((node, index) =>
    node === from.nodes[index] ? [] : [{ before: from.nodes[index], node }],
  )
}
type Pairs = ReturnType<typeof changedPairs>

/** Changes that arrive in a stream: typing in one form, nudging with arrows. */
function groupOf(pairs: Pairs) {
  if (!pairs?.length) return undefined
  if (pairs.every(({ before, node }) => node.data === before.data)) {
    const moved = pairs.filter(
      ({ before, node }) => !isEqual(node.position, before.position),
    )
    return `move:${moved.map(({ node }) => node.id).join()}`
  }
  return pairs.length === 1 ? `form:${pairs[0].node.id}` : undefined
}

/** A container growing around its children is layout, unless it was dragged. */
const isAutomaticSize = (pairs: Pairs) =>
  !!pairs?.length &&
  pairs.every(({ before, node }) =>
    sameNode({ ...node, width: before.width, height: before.height }, before),
  )

function publish(restored?: HistoryState['restored']) {
  const { canUndo, canRedo, restored: known } = useHistoryState.getState()
  const next = {
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    restored: restored ?? known,
  }
  if (restored || next.canUndo !== canUndo || next.canRedo !== canRedo)
    useHistoryState.setState(next)
}

/** Moves to `next` without a step, in the remembered states as well: undoing
 * something else must not bring the old version of these nodes back. */
function absorb(next: IGraph) {
  if (!present) return
  const nodes = new Map(next.nodes.map((node) => [node.id, node]))
  const edges = new Map(next.edges.map((edge) => [edge.id, edge]))
  const replaced = new Map<object, object>()
  for (const node of present.nodes)
    replaced.set(node, nodes.get(node.id) ?? node)
  for (const edge of present.edges)
    replaced.set(edge, edges.get(edge.id) ?? edge)
  const update = (graph: IGraph): IGraph => ({
    nodes: graph.nodes.map(
      (node) => (replaced.get(node) ?? node) as RAGFlowNodeType,
    ),
    edges: graph.edges.map((edge) => (replaced.get(edge) ?? edge) as Edge),
  })
  past = past.map(update)
  future = future.map(update)
  present = next
}

function record() {
  if (!present) return
  const live = withoutPlaceholder(useGraphStore.getState())
  const nodes = reuse(live.nodes, present.nodes, sameNode)
  const edges = reuse(live.edges, present.edges, sameEdge)
  if (nodes === present.nodes && edges === present.edges) {
    gesture = false
    return
  }
  const next = { nodes, edges }
  if (paused) return absorb(next)

  const pairs = changedPairs(present, next)
  // The end of a drag or a resize records the whole gesture. Only a moving
  // node counts: a saved graph may still carry the flag of an old drag.
  if (
    pairs?.some(
      ({ before, node }) =>
        (node.dragging || node.resizing) && node.data === before.data,
    )
  ) {
    gesture = true
    return
  }
  // What the last step made it grow by goes away with that step.
  const automatic =
    !gesture && latest?.input !== input && isAutomaticSize(pairs)
  gesture = false
  if (automatic || input === settled) return absorb(next)

  const now = Date.now()
  const group = groupOf(pairs)
  const continues =
    !!latest &&
    past.length > 0 &&
    (latest.input === input ||
      (!!group &&
        group === latest.group &&
        (composing || now - latest.at < PAUSE_MS)))
  if (!continues) past = [...past, present].slice(-STEP_LIMIT)
  latest = {
    input,
    group: continues && latest?.group !== group ? undefined : group,
    at: now,
  }
  present = next
  future = []

  // Typed and taken back again: nothing is left to undo.
  const origin = past[past.length - 1]
  if (
    continues &&
    reuse(nodes, origin.nodes, sameNode) === origin.nodes &&
    reuse(edges, origin.edges, sameEdge) === origin.edges
  ) {
    present = origin
    past = past.slice(0, -1)
    latest = null
  }
  publish()
}

/** The open form may show one tool of an agent, which can disappear while the
 * agent's tool node stays. */
function ownsClickedTool({ nodes, edges }: IGraph, id: string, tool?: string) {
  if (!tool) return true
  const owner = edges.find((edge) => edge.target === id)?.source
  const agent = nodes.find((node) => node.id === owner)
  return (
    !agent ||
    getAgentNodeTools(agent).some(
      (item) => (item.id || item.component_name) === tool,
    ) ||
    getAgentNodeMCP(agent).some((item) => item.mcp_id === tool)
  )
}

/** The open forms that show these nodes. A tool's form edits the agent that
 * owns it. */
const formsOf = (ids: string[], edges: Edge[]) => [
  ...ids,
  ...edges.flatMap(({ source, sourceHandle, target }) =>
    sourceHandle === NodeHandleId.Tool && ids.includes(source) ? target : [],
  ),
]

/** Puts a remembered state on the canvas and returns the forms it changed. */
function restore(target: IGraph) {
  const live = useGraphStore.getState()
  const current = new Map(live.nodes.map((node) => [node.id, node]))
  const changed: string[] = []
  const nodes = target.nodes.map((node) => {
    const known = current.get(node.id)
    if (!known)
      return {
        ...omit(node, ['measured', 'dragging']),
        selected: false,
      } as RAGFlowNodeType
    if (sameNode(node, known)) return known
    if (!isEqual(node.data, known.data)) changed.push(node.id)
    return {
      ...known,
      ...Object.fromEntries(NODE_FIELDS.map((field) => [field, node[field]])),
      // Resized once, its size stays something to save.
      resizing: node.resizing ?? known.resizing,
    } as RAGFlowNodeType
  })
  const kept = withoutPlaceholder(live)
  const pickers = live.nodes.filter((node) => !kept.nodes.includes(node))
  const pickerEdges = live.edges.filter((edge) => !kept.edges.includes(edge))
  const liveEdges = new Map(live.edges.map((edge) => [edge.id, edge]))
  const edges = target.edges.map((edge) => {
    const known = liveEdges.get(edge.id)
    return known && sameEdge(edge, known) ? known : { ...edge, selected: false }
  })
  const ids = new Set(nodes.map((node) => node.id))
  const formStays =
    ids.has(live.clickedNodeId) &&
    ownsClickedTool({ nodes, edges }, live.clickedNodeId, live.clickedToolId)
  const edgeIds = new Set(edges.map((edge) => edge.id))
  useGraphStore.setState({
    nodes: [...nodes, ...pickers],
    edges: [...edges, ...pickerEdges],
    selectedNodeIds: live.selectedNodeIds.filter((id) => ids.has(id)),
    selectedEdgeIds: live.selectedEdgeIds.filter((id) => edgeIds.has(id)),
    // An edge that comes back is not the one the pointer was on.
    hoveredEdgeId: liveEdges.has(live.hoveredEdgeId) ? live.hoveredEdgeId : '',
    ...(formStays ? {} : { clickedNodeId: '', clickedToolId: '' }),
  })
  return formsOf(changed, edges)
}

/** The open forms of these nodes start over. */
function startOver(ids: string[]) {
  const { restored } = useHistoryState.getState()
  return {
    ...restored,
    ...Object.fromEntries(ids.map((id) => [id, (restored[id] ?? 0) + 1])),
  }
}

function travel(back: boolean) {
  // A node is being dragged: its step does not exist yet.
  if (!present || gesture) return false
  const [from, to] = back ? [past, future] : [future, past]
  const target = from.at(-1)
  if (!target) return false
  from.pop()
  to.push(present)
  present = target
  latest = null
  const changed = restore(target)
  settleHistory()
  publish(startOver(changed))
  return true
}

export const undo = () => travel(true)
export const redo = () => travel(false)

/**
 * Gives a node earlier form values back from outside its form, for a notice
 * that offers to undo. Straight after the change that is the undo step
 * itself; once something else has happened it becomes a step of its own.
 */
export function restoreNodeForm(
  nodeId: string,
  values: Record<string, unknown>,
) {
  const holds = (graph?: IGraph) => {
    const node = graph?.nodes.find(({ id }) => id === nodeId)
    const form = node?.data.form as Record<string, unknown> | undefined
    return (
      !!node &&
      Object.entries(values).every(([key, value]) =>
        isEqual(form?.[key], value),
      )
    )
  }
  const live = useGraphStore.getState()
  // Deleted, or undone in another way.
  if (!live.getNode(nodeId) || holds(live)) return
  if (holds(past.at(-1)) && undo()) return
  live.updateNodeForm(nodeId, values)
  publish(startOver([nodeId]))
}

/** What the last input caused has been recorded; anything that follows
 * without new input is the app's own work. */
export function settleHistory() {
  settled = input
}

/** Runs `change` as part of the current state, e.g. the values typed for a run. */
export function withoutHistory<Result>(change: () => Result): Result {
  paused = true
  try {
    return change()
  } finally {
    paused = false
  }
}

/** Forgets every step and starts from the graph as it is now. */
export function resetHistory(restored: HistoryState['restored'] = {}) {
  past = []
  future = []
  latest = null
  gesture = false
  present = withoutPlaceholder(useGraphStore.getState())
  settleHistory()
  publish(restored)
}

/** Loads a graph from the server. The open graph read back after a save keeps
 * its steps; another one starts over, and so does the open form of a node that
 * is different there, which would write its old values back. Any other form
 * stays: who is typing in it would lose the field, and the next Backspace
 * would delete the node. */
export function hydrateHistory(load: () => void, another: boolean) {
  const before = new Map(
    useGraphStore.getState().nodes.map(({ id, data }) => [id, data]),
  )
  withoutHistory(load)
  if (!present || !another) return
  const { nodes, edges } = useGraphStore.getState()
  const changed = nodes.filter(({ id, data }) => !isEqual(data, before.get(id)))
  resetHistory(
    startOver(
      formsOf(
        changed.map(({ id }) => id),
        edges,
      ),
    ),
  )
}

/** Records steps until the returned function is called. */
export function startHistory() {
  const onInput = () => {
    input += 1
  }
  // Two clicks in one form are two decisions; two keystrokes are one text.
  const onPoint = () => {
    input += 1
    if (latest) latest.group = undefined
  }
  const onComposition = ({ type }: Event) => {
    if (type === 'compositionstart' && latest) {
      if (Date.now() - latest.at >= PAUSE_MS) latest.group = undefined
    }
    composing = type === 'compositionstart'
  }
  const listeners: [string, (event: Event) => void][] = [
    ['keydown', onInput],
    ['input', onInput],
    ['pointerdown', onPoint],
    ['click', onPoint],
    ['drop', onPoint],
    ['compositionstart', onComposition],
    ['compositionend', onComposition],
  ]
  for (const [type, listener] of listeners)
    window.addEventListener(type, listener, true)
  const unsubscribe = useGraphStore.subscribe((state, previous) => {
    if (state.nodes !== previous.nodes || state.edges !== previous.edges)
      record()
  })
  resetHistory()
  return () => {
    unsubscribe()
    for (const [type, listener] of listeners)
      window.removeEventListener(type, listener, true)
    past = []
    future = []
    present = null
    composing = false
    useHistoryState.setState(initialState)
  }
}
