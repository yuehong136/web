import type { Edge, XYPosition } from '@xyflow/react'
import { Operator } from '../constant'
import {
  isIterationContainerLabel,
  isIterationStartNode,
  ITERATION_DEFAULT_SIZE,
} from '../iteration-layout'
import type { RAGFlowNodeType } from '../types'

/** What a card takes up before it has been measured. */
const CARD = { width: 208, height: 96 }
const TALL: Partial<Record<string, Size>> = {
  [Operator.Switch]: { width: 208, height: 168 },
  [Operator.Categorize]: { width: 208, height: 136 },
}
const START = { width: 36, height: 36 }
/** Between two joined cards: room for the line and its arrow. */
const GAP = 56
/** Between cards that are merely close to each other. */
const MARGIN = 24

type Size = { width: number; height: number }
type Place = { position: XYPosition; parentId?: string }
interface Box {
  left: number
  right: number
  top: number
  bottom: number
}

export const sizeForOperator = (operator: string): Size =>
  isIterationContainerLabel(operator)
    ? ITERATION_DEFAULT_SIZE
    : (TALL[operator] ?? CARD)

function sizeOf(node: RAGFlowNodeType): Size {
  const fallback = isIterationStartNode(node)
    ? START
    : sizeForOperator(node.data.label)
  return {
    width: node.measured?.width ?? node.width ?? fallback.width,
    height: node.measured?.height ?? node.height ?? fallback.height,
  }
}

/** A node's position is the middle of its top edge. */
const boxAt = ({ x, y }: XYPosition, { width, height }: Size): Box => ({
  left: x - width / 2,
  right: x + width / 2,
  top: y,
  bottom: y + height,
})
const boxOf = (node: RAGFlowNodeType) => boxAt(node.position, sizeOf(node))

/** Where a node lies on the canvas, also when it is held by a container. */
export function boxOnCanvas(
  nodes: RAGFlowNodeType[],
  id: string,
): Box | undefined {
  const node = nodes.find((item) => item.id === id)
  if (!node) return undefined
  const { left, right, top, bottom } = boxOf(node)
  const holder = node.parentId && boxOnCanvas(nodes, node.parentId)
  if (!holder) return { left, right, top, bottom }
  return {
    left: holder.left + left,
    right: holder.left + right,
    top: holder.top + top,
    bottom: holder.top + bottom,
  }
}

/** Less than the margin apart, give or take what rounding does to a place that
 * was worked out to be exactly that far away. */
const touches = (a: Box, b: Box) =>
  Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 - MARGIN &&
  Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1 - MARGIN

/** `position`, or the nearest place straight below it that no card covers; or
 * above it as well, when `upward`. Notes are not in the way: they lie around
 * the cards they describe. */
export function freePlace(
  nodes: RAGFlowNodeType[],
  { position, parentId }: Place,
  size: Size,
  upward = false,
): XYPosition {
  const taken = nodes
    .filter(
      (node) =>
        node.parentId === parentId &&
        node.data.label !== Operator.Note &&
        node.data.label !== Operator.Placeholder,
    )
    .map(boxOf)
  const isFree = (y: number) => {
    const box = boxAt({ x: position.x, y }, size)
    return !taken.some((other) => touches(box, other))
  }
  const wanted = position.y
  const ys = [wanted, ...taken.map(({ bottom }) => bottom + MARGIN)]
  if (upward) ys.push(...taken.map(({ top }) => top - MARGIN - size.height))
  const [y = wanted] = ys
    .filter((at) => (upward || at >= wanted) && isFree(at))
    .sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted))
  return { x: position.x, y }
}

/** The place for a node that follows `source`, or comes before it. */
export function placeBeside(
  nodes: RAGFlowNodeType[],
  source: RAGFlowNodeType,
  size: Size,
  before = false,
): Place {
  const box = boxOf(source)
  const { parentId } = source
  const x = before
    ? box.left - GAP - size.width / 2
    : box.right + GAP + size.width / 2
  const position = { x, y: box.top }
  return { parentId, position: freePlace(nodes, { position, parentId }, size) }
}

/** `first` and everything that comes after it on the same surface. */
export function downstreamOf(
  nodes: RAGFlowNodeType[],
  edges: Edge[],
  first: string,
  source?: string,
) {
  const parents = new Map(nodes.map((node) => [node.id, node.parentId]))
  const found = new Set([first])
  // A set grows while it is iterated.
  for (const id of found)
    for (const edge of edges)
      if (
        edge.source === id &&
        edge.target !== source &&
        parents.has(edge.target) &&
        parents.get(edge.target) === parents.get(first)
      )
        found.add(edge.target)
  return found
}

const distance = (a: Box, b: Box) =>
  Math.hypot(
    Math.max(0, a.left - b.right, b.left - a.right),
    Math.max(0, a.top - b.bottom, b.top - a.bottom),
  )

/** The nodes to move, and the notes that go along: nothing ties a note to a
 * card, so it stays with the nearest one. */
export function withNotes(
  nodes: RAGFlowNodeType[],
  ids: ReadonlySet<string>,
): Set<string> {
  const all = new Set(ids)
  const cards = nodes.filter(({ data }) => data.label !== Operator.Note)
  for (const note of nodes) {
    if (note.data.label !== Operator.Note) continue
    const box = boxOf(note)
    let near = { id: '', gap: Infinity }
    for (const card of cards) {
      if (card.parentId !== note.parentId) continue
      const gap = distance(box, boxOf(card))
      if (gap < near.gap) near = { id: card.id, gap }
    }
    if (ids.has(near.id)) all.add(note.id)
  }
  return all
}

export const moveNodes = (
  nodes: RAGFlowNodeType[],
  ids: ReadonlySet<string>,
  { x, y }: XYPosition,
) =>
  x || y
    ? nodes.map((node) =>
        ids.has(node.id)
          ? {
              ...node,
              position: { x: node.position.x + x, y: node.position.y + y },
            }
          : node,
      )
    : nodes

/**
 * Room for a card between the two ends of an edge. When it does not fit, the
 * target and all that follows it move on, to the right or down, whichever way
 * the line runs. A line that leads back is left as it is.
 */
export function placeBetween(
  nodes: RAGFlowNodeType[],
  edges: Edge[],
  edge: Edge,
  size: Size,
): { nodes: RAGFlowNodeType[]; place: Place } | undefined {
  const source = nodes.find((node) => node.id === edge.source)
  const target = nodes.find((node) => node.id === edge.target)
  if (!source || !target) return undefined

  const from = boxOf(source)
  const to = boxOf(target)
  const middle = {
    x: (source.position.x + target.position.x) / 2,
    y: (from.top + from.bottom + to.top + to.bottom) / 4 - size.height / 2,
  }
  const push = { x: 0, y: 0 }
  if (to.left >= from.right) {
    push.x = Math.max(0, from.right + size.width + 2 * GAP - to.left)
    middle.x = (from.right + to.left + push.x) / 2
  } else if (to.top >= from.bottom) {
    push.y = Math.max(0, from.bottom + size.height + 2 * GAP - to.top)
    middle.y = (from.bottom + to.top + push.y - size.height) / 2
  }

  const moved = moveNodes(
    nodes,
    withNotes(nodes, downstreamOf(nodes, edges, target.id, source.id)),
    push,
  )
  const { parentId } = source
  return {
    nodes: moved,
    place: {
      parentId,
      position: freePlace(moved, { position: middle, parentId }, size, true),
    },
  }
}
