/**
 * A native modal dialog paints over the whole document and makes the rest of
 * it inert, toasts included. The toaster therefore lives in one element that
 * moves into the topmost open dialog and back to the page, where its messages
 * can be seen, pressed and reached with Tab.
 */
let layer: HTMLDivElement | undefined
const spots: { dialog: HTMLElement; before: Node | null }[] = []

function place() {
  if (!layer) return
  const spot = spots.at(-1)
  const parent = spot?.dialog ?? document.body
  if (layer.parentNode !== parent)
    parent.insertBefore(layer, spot?.before ?? null)
}

/** The element the toaster renders into. */
export function getToastLayer() {
  if (!layer) {
    layer = document.createElement('div')
    layer.dataset.slot = 'toast-layer'
  }
  return layer
}

export function attachToastLayer() {
  getToastLayer()
  place()
  return () => layer?.remove()
}

/** Keeps toasts inside this dialog until the returned function is called. */
export function raiseToasts(dialog: HTMLElement, before: Node | null) {
  const spot = { dialog, before }
  spots.push(spot)
  place()
  return () => {
    spots.splice(spots.indexOf(spot), 1)
    place()
  }
}
