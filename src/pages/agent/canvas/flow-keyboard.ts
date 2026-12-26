import type { FocusEvent, KeyboardEvent } from 'react'
import { editNote, followEdge } from './canvas-state'

/** The edge that an element, or the tools it sits in, belongs to. */
function edgeIdOf(target: EventTarget | null) {
  const owner =
    target instanceof Element &&
    target.closest<HTMLElement | SVGElement>(
      '.react-flow__edge, .react-flow__edge-toolbar',
    )
  return (owner && owner.dataset.id) || ''
}

/** All edges come before all tools on the page, so Tab is led from an edge to
 * its own tools; they lead back to it (see EdgeTools). */
function enterEdgeTools(event: KeyboardEvent, edge: Element) {
  const tools = document.querySelector<HTMLElement>(
    `.react-flow__edge-toolbar[data-id="${CSS.escape(edgeIdOf(edge))}"] button`,
  )
  if (!tools) return
  event.preventDefault()
  tools.focus()
}

/** Stands for a click on the node, which selects it and opens its form. */
const OPENS_WITH_ENTER =
  '.react-flow__node:not(.react-flow__node-noteNode, .react-flow__node-placeholderNode)'

/** For the flow surface, because edges and nodes take no handlers of their
 * own. Constant, so they never make the flow render. */
export const flowKeyboard = {
  onFocus: (event: FocusEvent) => followEdge(edgeIdOf(event.target)),
  onBlur: (event: FocusEvent) => followEdge(edgeIdOf(event.relatedTarget)),
  onKeyDown: (event: KeyboardEvent) => {
    const { target, key } = event
    if (!(target instanceof Element)) return
    if (key === 'Tab' && !event.shiftKey && target.matches('.react-flow__edge'))
      enterEdgeTools(event, target)
    if (
      key === 'Enter' &&
      target instanceof HTMLElement &&
      target.matches('.react-flow__node-noteNode.draggable')
    ) {
      // Or the new line would land in the note that opens.
      event.preventDefault()
      editNote(target.dataset.id ?? '')
    } else if (key === 'Enter' && target.matches(OPENS_WITH_ENTER)) {
      ;(target as HTMLElement).click()
    }
  },
}
