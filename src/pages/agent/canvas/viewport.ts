import {
  getViewportForBounds,
  type Edge,
  type NodeOrigin,
  type ReactFlowInstance,
  type Viewport,
} from '@xyflow/react'
import useGraphStore from '../store'
import type { RAGFlowNodeType } from '../types'
import { boxOnCanvas } from '../utils/place-node'
import { panDuration } from './canvas-state'

type Flow = ReactFlowInstance<RAGFlowNodeType, Edge>
interface Size {
  width: number
  height: number
}

/** The position of a node is the middle of its top edge. The provider has to
 * know as well: React Flow places the nodes before it reads this from the flow,
 * and would fit the view to the wrong places. */
export const NODE_ORIGIN: NodeOrigin = [0.5, 0]

/** Far enough out for the largest flows to be seen whole. */
export const MIN_ZOOM = 0.1
/** A flow of a few nodes is shown at its own size, not blown up. */
export const FIT_VIEW = { maxZoom: 1 }

/** Room for the node's toolbar and for the canvas controls, in pixels. */
const EDGE = 64

/** The movement under way: something asked for in the meantime starts from
 * where it ends, not from the frame it happens to be at. */
let journey: { to: Viewport; until: number } | undefined

const destination = (flow: Flow) =>
  journey && performance.now() < journey.until ? journey.to : flow.getViewport()

function travel(flow: Flow, to: Viewport) {
  const duration = panDuration()
  journey = { to, until: performance.now() + duration }
  void flow.setViewport(to, { duration, interpolate: 'linear' })
}

function boxInView(id: string, { x, y, zoom }: Viewport) {
  const box = boxOnCanvas(useGraphStore.getState().nodes, id)
  return (
    box && {
      left: box.left * zoom + x,
      right: box.right * zoom + x,
      top: box.top * zoom + y,
      bottom: box.bottom * zoom + y,
    }
  )
}

/** Whether any of the node lies on a canvas of this size. */
export function isInView(flow: Flow, id: string, { width, height }: Size) {
  const box = boxInView(id, destination(flow))
  return (
    !!box &&
    box.left < width &&
    box.right > 0 &&
    box.top < height &&
    box.bottom > 0
  )
}

/** How far `low`–`high` has to move to lie between `min` and `max`. */
const shift = (low: number, high: number, min: number, max: number) =>
  Math.max(0, min - low) || Math.min(0, max - high)

/** Pans just far enough to show a node whole on a canvas of this size. */
export function reveal(
  flow: Flow,
  id: string,
  { width, height }: Size,
  margin = EDGE,
) {
  const view = destination(flow)
  const box = boxInView(id, view)
  if (!box) return
  const x = shift(box.left, box.right, margin, width - margin)
  const y = shift(box.top, box.bottom, margin, height - margin)
  if (x || y) travel(flow, { ...view, x: view.x + x, y: view.y + y })
}

/** Goes to a node, and close enough to read it. */
export function goToNode(flow: Flow, id: string, { width, height }: Size) {
  const box = boxOnCanvas(useGraphStore.getState().nodes, id)
  if (!box) return
  const bounds = {
    x: box.left,
    y: box.top,
    width: box.right - box.left,
    height: box.bottom - box.top,
  }
  travel(
    flow,
    getViewportForBounds(
      bounds,
      width,
      height,
      MIN_ZOOM,
      FIT_VIEW.maxZoom,
      0.3,
    ),
  )
}

export const fitAll = (flow: Flow) =>
  void flow.fitView({ ...FIT_VIEW, duration: panDuration() })

/** Shows what is selected as large as it fits. */
export function fitSelection(flow: Flow) {
  const nodes = useGraphStore.getState().selectedNodeIds.map((id) => ({ id }))
  if (nodes.length)
    void flow.fitView({ ...FIT_VIEW, nodes, duration: panDuration() })
}

let zooming: { to: number; until: number } | undefined

function zoomTo(flow: Flow, to: number) {
  const duration = panDuration()
  zooming = { to, until: performance.now() + duration }
  void flow.zoomTo(to, { duration })
}

/** One step closer (1) or further away (-1). Quick presses add up. */
export function zoomBy(flow: Flow, step: 1 | -1) {
  const from =
    zooming && performance.now() < zooming.until ? zooming.to : flow.getZoom()
  zoomTo(flow, from * 1.2 ** step)
}

/** What the zoom menu offers, each also with Shift and its digit. */
export const VIEW_COMMANDS = [
  { name: 'half', digit: 5, run: (flow: Flow) => zoomTo(flow, 0.5) },
  { name: 'full', digit: 0, run: (flow: Flow) => zoomTo(flow, 1) },
  { name: 'all', digit: 1, run: fitAll },
  { name: 'selection', digit: 2, run: fitSelection },
] as const
