import type { KeyboardEvent } from 'react'
import { isEditableKeyboardTarget } from '@/lib/commands/keyboard'
import useGraphStore from '../store'

/**
 * Escape on a node, or on a button in it: closes what was opened last, or
 * else lets go of the selection. The focus stays on the node. React Flow acts
 * on every press, whatever closes with it: it drops the node and the focus,
 * and takes the node back the next time.
 */
export function escapeFromNode(
  event: KeyboardEvent,
  /** Beside the canvas, the form of the clicked node goes first. */
  closeForm?: () => void,
) {
  const target = event.target as Element
  if (
    event.key !== 'Escape' ||
    isEditableKeyboardTarget(target) ||
    !target.closest('.react-flow__node')
  )
    return
  event.stopPropagation()
  if (closeForm && target.matches('.react-flow__node')) {
    closeForm()
    return
  }
  // The panels listen on the document, where the press no longer arrives.
  const press = new window.KeyboardEvent('keydown', {
    key: 'Escape',
    bubbles: true,
    cancelable: true,
  })
  document.body.dispatchEvent(press)
  const { nodes, selectNodeIds } = useGraphStore.getState()
  if (!press.defaultPrevented && nodes.some(({ selected }) => selected))
    selectNodeIds([])
}
