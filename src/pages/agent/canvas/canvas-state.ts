import type { HandleType, Position, XYPosition } from '@xyflow/react'
import { create } from 'zustand'
import { motionDuration } from '@/lib/motion-duration'

/** The handle a new node gets joined to. */
export interface HandleSource {
  nodeId: string
  id?: string
  type: HandleType
  position: Position
}

/** Where the picked node goes. */
export type PickerTarget =
  | { kind: 'handle'; source: HandleSource }
  /** A connection was dropped on the canvas; a stand-in node holds the place. */
  | { kind: 'drop'; placeholderId: string }
  | { kind: 'edge'; edgeId: string }
  /** `point` is on the screen; without one the node goes to the middle. */
  | { kind: 'canvas'; point?: XYPosition }

export interface PickerRequest {
  target: PickerTarget
  /** The spot the picker opens beside. It closes when the canvas moves. */
  anchor: DOMRect
  openedAt: number
}

interface CanvasState {
  picker: PickerRequest | null
  /** What is typed in the picker, or before its search field is there. */
  pickerQuery: string
  /** The edge, or its tools, that has the keyboard focus. */
  focusedEdgeId: string
  editingNoteId: string
  /** Where the typing starts. */
  noteField: 'title' | 'text'
  inspected: InspectedNode | null
  /** How often the open settings were asked to close from outside the canvas. */
  dismissals: number
  /** Why the canvas cannot be replaced right now. */
  held?: 'locked' | 'running'
}

/** A node to show with its settings, asked for from outside the canvas. */
interface InspectedNode {
  nodeId: string
  /** The tool to open, for a node that holds an agent's tools. */
  toolId?: string
}

/** What is open on the canvas. Kept apart from the graph, which is saved, and
 * from context, which draws every node and edge again. */
export const useCanvasState = create<CanvasState>(() => ({
  picker: null,
  pickerQuery: '',
  focusedEdgeId: '',
  editingNoteId: '',
  noteField: 'text',
  inspected: null,
  dismissals: 0,
}))

export const resetCanvasState = () =>
  useCanvasState.setState(useCanvasState.getInitialState(), true)

export function openNodePicker(
  target: PickerTarget,
  anchor: Element | XYPosition,
) {
  useCanvasState.setState({
    picker: {
      target,
      anchor:
        anchor instanceof Element
          ? anchor.getBoundingClientRect()
          : new DOMRect(anchor.x, anchor.y, 0, 0),
      openedAt: performance.now(),
    },
    pickerQuery: '',
  })
}

export const setPickerQuery = (pickerQuery: string) =>
  useCanvasState.setState({ pickerQuery })

export function closeNodePicker() {
  if (useCanvasState.getState().picker)
    useCanvasState.setState({ picker: null })
}

export const editNote = (
  id: string,
  noteField: CanvasState['noteField'] = 'text',
) => useCanvasState.setState({ editingNoteId: id, noteField })

export const inspectNode = (nodeId: string, toolId?: string) =>
  useCanvasState.setState({ inspected: { nodeId, toolId } })

/** Closes the settings of a node, for what lies under them. */
export const dismissNodeForm = () =>
  useCanvasState.setState(({ dismissals }) => ({ dismissals: dismissals + 1 }))

/** How long the canvas travels to what it is asked to show, in milliseconds. */
export const panDuration = () => motionDuration('--motion-panel')

export const nodeElement = (id: string) =>
  document.querySelector<HTMLElement>(
    `.react-flow__node[data-id="${CSS.escape(id)}"]`,
  )

export const edgeElement = (id: string) =>
  document.querySelector<SVGGElement>(
    `.react-flow__edge[data-id="${CSS.escape(id)}"]`,
  )

export function followEdge(id: string) {
  if (useCanvasState.getState().focusedEdgeId !== id)
    useCanvasState.setState({ focusedEdgeId: id })
}

/** Also tells the state: React reports no focus event for a focus that moves
 * while it is updating the page. */
export function focusEdge(id: string) {
  edgeElement(id)?.focus({ preventScroll: true })
  followEdge(id)
}

/** Takes over what is being typed in a note, for a save that cannot wait for
 * the field to lose the focus. */
export function commitOpenNote() {
  const { editingNoteId } = useCanvasState.getState()
  const focused = document.activeElement
  if (
    editingNoteId &&
    focused instanceof HTMLElement &&
    nodeElement(editingNoteId)?.contains(focused)
  )
    focused.blur()
}
