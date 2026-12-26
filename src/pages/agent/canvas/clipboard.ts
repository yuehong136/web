import type { XYPosition } from '@xyflow/react'
import { t } from 'i18next'
import { toast } from '@/lib/toast'
import { Operator } from '../constant'
import useGraphStore from '../store'
import {
  copyNodes,
  pasteNodes,
  type NodeCopy,
  type PastePlace,
} from '../utils/clone-nodes'

/** How far a copy lands from its original when no better place is known. */
const STEP = 40
/** A hand on the mouse is never quite still. */
const SLOP = 8

/** Kept in memory for the open canvas: a node refers to the others by id. */
let clipboard: {
  copy: NodeCopy
  /** Where the pointer was at the last copy or paste. */
  pointer?: XYPosition
  /** The newest paste, for the next one to land beside. */
  last: PastePlace
} | null = null

export const clearClipboard = () => {
  clipboard = null
}

export const canPaste = () => !!clipboard

const selectedIds = () =>
  useGraphStore
    .getState()
    .nodes.flatMap((node) => (node.selected ? [node.id] : []))

const shifted = ({ offset, at }: PastePlace): PastePlace => ({
  offset: { x: offset.x + STEP, y: offset.y + STEP },
  ...(at && { at: { x: at.x + STEP, y: at.y + STEP } }),
})

/** Adds the copy as one change, and selects it in place of its original. */
function insert(copy: NodeCopy, place: PastePlace) {
  const graph = useGraphStore.getState()
  const added = pasteNodes(graph, copy, place)
  if (added.skipped.length)
    toast.info(
      t('agent.canvas.clipboard.onlyOne', {
        names: added.skipped.map((node) => node.data.name).join(', '),
      }),
    )
  if (!added.nodes.length) return false
  graph.setNodes([
    ...graph.nodes.map((node) =>
      node.selected ? { ...node, selected: false } : node,
    ),
    ...added.nodes,
  ])
  graph.setEdges([
    ...graph.edges.map((edge) =>
      edge.selected ? { ...edge, selected: false } : edge,
    ),
    ...added.edges,
  ])
  for (const container of added.containers)
    graph.resizeIterationContainer(container)
  return true
}

function take(ids: string[]) {
  const copy = copyNodes(useGraphStore.getState(), ids)
  if (!copy && ids.length) toast.info(t('agent.canvas.clipboard.notCopied'))
  return copy
}

/** Returns false when nothing is selected, so the browser copies as usual. */
export function copySelection(pointer?: XYPosition) {
  const ids = selectedIds()
  if (!ids.length) return false
  const copy = take(ids)
  if (copy) clipboard = { copy, pointer, last: { offset: { x: 0, y: 0 } } }
  return true
}

/** Pastes at the pointer; again beside the last paste while it rests there. */
export function pasteClipboard(
  pointer: XYPosition | undefined,
  toCanvas: (point: XYPosition) => XYPosition,
) {
  if (!clipboard) return false
  const moved =
    pointer &&
    (!clipboard.pointer ||
      Math.hypot(
        pointer.x - clipboard.pointer.x,
        pointer.y - clipboard.pointer.y,
      ) > SLOP)
  const next = shifted(clipboard.last)
  const place = moved ? { ...next, at: toCanvas(pointer) } : next
  clipboard = {
    ...clipboard,
    pointer: moved ? pointer : clipboard.pointer,
    last: place,
  }
  return insert(clipboard.copy, place)
}

export function duplicateNodes(ids: string[]) {
  const copy = take(ids)
  return !!copy && insert(copy, shifted({ offset: { x: 0, y: 0 } }))
}

export const duplicateSelection = () => duplicateNodes(selectedIds())

export function selectAllNodes() {
  const { nodes, setNodes } = useGraphStore.getState()
  setNodes(
    nodes.map((node) =>
      node.selected || node.data.label === Operator.Placeholder
        ? node
        : { ...node, selected: true },
    ),
  )
}
