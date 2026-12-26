import type { Edge, ReactFlowInstance, XYPosition } from '@xyflow/react'
import { useEffect, type RefObject } from 'react'
import { isEditableKeyboardTarget } from '@/lib/commands/keyboard'
import {
  clearClipboard,
  copySelection,
  duplicateSelection,
  pasteClipboard,
  selectAllNodes,
} from '../canvas/clipboard'
import { toggleMiniMap } from '../canvas/view-preferences'
import { VIEW_COMMANDS } from '../canvas/viewport'
import { redo, undo } from '../history/graph-history'
import type { RAGFlowNodeType } from '../types'

const EDITORS = '.monaco-editor, [role="textbox"]'

/** Whether the focus is on the page as a whole: the body, or the region that a
 * click on the empty canvas gives it to. */
const isPage = (target: Element, canvas: HTMLElement | null) =>
  target !== canvas && target.contains(canvas)

/** Text fields and code editors keep their own undo and clipboard; other
 * panels and dialogs are none of the canvas's business. */
function ownsKeys(target: EventTarget | null, canvas: HTMLElement | null) {
  if (!(target instanceof Element)) return false
  if (isEditableKeyboardTarget(target) || target.closest(EDITORS)) return false
  return (
    isPage(target, canvas) ||
    !!canvas?.contains(target) ||
    !!target.closest('[data-node-form], [data-canvas-keys]')
  )
}

/** Next to the new selection, a focus ring on the original reads as one more
 * selected node. */
function releaseFocusedNode() {
  const focused = document.activeElement
  if (focused instanceof HTMLElement && focused.matches('.react-flow__node'))
    focused.blur()
}

/** A bare letter also moves through open lists and menus, so it counts only
 * on the canvas itself. */
const isOnCanvas = (target: EventTarget | null, canvas: HTMLElement | null) =>
  target instanceof Element &&
  (isPage(target, canvas) || !!target.closest('.react-flow'))

/**
 * Undo, redo, copy, paste, duplicate, select all, N to add a node, M for the
 * map, and Shift with a digit for the zoom. `onReplaced` runs when new nodes
 * take over the selection.
 */
export function useCanvasShortcuts({
  canvas,
  flow,
  locked = false,
  onAddNode,
  onReplaced,
}: {
  canvas: RefObject<HTMLElement | null>
  flow?: ReactFlowInstance<RAGFlowNodeType, Edge>
  /** Nothing gets selected, added or taken back while the canvas is locked. */
  locked?: boolean
  onAddNode: (pointer?: XYPosition) => void
  onReplaced: () => void
}) {
  useEffect(() => clearClipboard, [])

  useEffect(() => {
    let pointer: XYPosition | undefined
    const onPointerMove = ({
      target,
      clientX: x,
      clientY: y,
    }: PointerEvent) => {
      const over =
        target instanceof Element &&
        target.closest('.react-flow') &&
        canvas.current?.contains(target)
      pointer = over ? { x, y } : undefined
    }

    const replaced = () => {
      releaseFocusedNode()
      onReplaced()
    }

    /** Whether the shortcut did something; otherwise the browser handles it. */
    const run = (key: string, shift: boolean) => {
      switch (key) {
        case 'z':
          if (shift) redo()
          else undo()
          return true
        case 'y':
          redo()
          return true
        case 'c':
          // Text that was selected in a form or on a card wins.
          return !!window.getSelection()?.isCollapsed && copySelection(pointer)
        case 'v':
          if (!flow) return false
          if (pasteClipboard(pointer, flow.screenToFlowPosition)) replaced()
          return true
        case 'd':
          if (duplicateSelection()) replaced()
          return true
        case 'a':
          selectAllNodes()
          return true
        default:
          return false
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        (event.metaKey && event.ctrlKey) ||
        !ownsKeys(event.target, canvas.current)
      )
        return
      const key = event.key.toLowerCase()
      const command = event.metaKey || event.ctrlKey
      // By the place of the key: what a digit types with Shift differs from
      // keyboard to keyboard.
      const view =
        event.shiftKey &&
        !command &&
        VIEW_COMMANDS.find(({ digit }) => event.code === `Digit${digit}`)
      if (view) {
        if (!flow || !isOnCanvas(event.target, canvas.current)) return
        event.preventDefault()
        view.run(flow)
        return
      }
      if (event.shiftKey && key !== 'z') return
      if (locked && ['a', 'd', 'n', 'v', 'y', 'z'].includes(key)) {
        // Nor does the browser select the page or bookmark it instead.
        if (command) event.preventDefault()
        return
      }
      if (!command) {
        if (event.repeat || !isOnCanvas(event.target, canvas.current)) return
        if (key === 'm') toggleMiniMap()
        if (key !== 'n') return
        // The letter must not land in the search field that opens.
        event.preventDefault()
        onAddNode(pointer)
        return
      }
      // A held key repeats undo, but one press makes one copy.
      if (event.repeat && (key === 'd' || key === 'v')) event.preventDefault()
      else if (run(key, event.shiftKey)) event.preventDefault()
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [canvas, flow, locked, onAddNode, onReplaced])
}
