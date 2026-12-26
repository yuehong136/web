const CONTROLS =
  'button, input, textarea, select, a[href], summary, iframe, audio[controls], video[controls], [contenteditable="true"], [tabindex]'

/** Controls the Tab key reaches in the panel, in document order. */
function tabbableIn(panel: HTMLElement) {
  return [...panel.querySelectorAll<HTMLElement>(CONTROLS)].filter(
    (node) =>
      node.tabIndex >= 0 &&
      !node.matches(':disabled, [type="hidden"]') &&
      !node.closest('[hidden], [inert], [aria-hidden="true"]'),
  )
}

/** Focuses the first node that accepts it; a hidden one leaves focus alone. */
export function focusFirst(nodes: HTMLElement[]) {
  return nodes.some((node) => {
    node.focus()
    return document.activeElement === node
  })
}

/** Wraps Tab around the panel: `forward` enters at its start, else its end. */
export function wrapDialogFocus(panel: HTMLElement, forward: boolean) {
  const nodes = tabbableIn(panel)
  if (!focusFirst(forward ? nodes : nodes.reverse())) panel.focus()
}

/**
 * Moves focus into a dialog that has just opened: to the control that asked
 * for it, or the first one of the content. A focusable tab panel is a region,
 * not a control, and the close button comes first in the document but is where
 * a dialog ends, so those are only taken last.
 */
export function enterDialog(panel: HTMLElement, requested: Element | null) {
  if (requested instanceof HTMLElement && panel.contains(requested)) {
    requested.focus()
    return
  }
  const nodes = tabbableIn(panel)
  const [target] = [
    ...nodes.filter((node) => node.hasAttribute('autofocus')),
    ...nodes.filter(
      (node) => !node.matches('[role="tabpanel"], [data-slot="dialog-close"]'),
    ),
    ...nodes,
  ]
  // On a touch screen a focused field raises the keyboard over the dialog.
  const covers =
    target?.matches('input, textarea, [contenteditable="true"]') &&
    !target.hasAttribute('autofocus') &&
    window.matchMedia?.('(pointer: coarse)')?.matches
  // The dialog opens at its top even when that control is further down.
  ;(covers || !target ? panel : target).focus({ preventScroll: true })
}

/**
 * Where focus can go back to: the focused control, then the button of every
 * popup it sits in. A menu item is gone by the time its dialog closes, the
 * menu's button is not.
 */
export function dialogOpeners() {
  const openers: HTMLElement[] = []
  let node = document.activeElement
  while (
    node instanceof HTMLElement &&
    node !== document.body &&
    !openers.includes(node)
  ) {
    openers.push(node)
    const popup = node.closest('[role="menu"], [role="dialog"]')
    node = popup?.id
      ? document.querySelector(`[aria-controls=${JSON.stringify(popup.id)}]`)
      : null
  }
  return openers
}
