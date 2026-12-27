/**
 * Layers with an exit animation of their own. Of a Base UI portal those are its
 * backdrop, popup or positioner and the popup in it, but not what is open
 * further down: an unfolded section must not fold up while its dialog leaves.
 */
const SURFACES = [
  '[data-slot="dialog-scrim"]',
  '[data-slot="dialog-panel"]',
  '[data-slot="bulk-action-bar"]',
  '[data-slot="upload-dock"]',
  '[data-slot="chunk-edit-dock"]',
  '[data-slot="save-dock"]',
  '[data-base-ui-portal] > [data-open]',
  '[data-base-ui-portal] > [data-open] > [data-open]',
].join()

/** What a cloned node leaves behind: scroll offsets, drawings and frames. */
function copyVisibleState(source: Element, copy: Element) {
  const sources = source.querySelectorAll('*')
  const copies = copy.querySelectorAll('*')
  const scrolled: [Element, number, number][] = []
  sources.forEach((node, index) => {
    const twin = copies[index]
    if (node.scrollTop || node.scrollLeft)
      scrolled.push([twin, node.scrollTop, node.scrollLeft])
    if (node.matches('iframe, video, audio')) {
      // A copy must not load, play or run anything only to fade out.
      twin.removeAttribute('src')
      twin.removeAttribute('srcdoc')
      twin.replaceChildren()
    }
    // A checked copy would clear the page's own radios of the same name.
    if (node instanceof HTMLInputElement) twin.removeAttribute('name')
    if (node instanceof HTMLSelectElement)
      (twin as HTMLSelectElement).selectedIndex = node.selectedIndex
    if (node instanceof HTMLCanvasElement && node.width && node.height) {
      ;(twin as HTMLCanvasElement).getContext('2d')?.drawImage(node, 0, 0)
    } else if (node instanceof HTMLVideoElement && node.videoWidth) {
      const frame = document.createElement('canvas')
      frame.className = node.className
      frame.style.cssText = node.style.cssText
      frame.width = node.videoWidth
      frame.height = node.videoHeight
      frame.getContext('2d')?.drawImage(node, 0, 0)
      twin.replaceWith(frame)
    }
  })
  return () =>
    scrolled.forEach(([node, top, left]) => node.scrollTo({ top, left }))
}

/**
 * Plays the exit of a layer on a still picture of it, taken as React removes
 * the real one: a native dialog, the portal of a Base UI modal, a docked bar.
 * Half of the callers unmount a dialog together with its owner, and most clear
 * the edited item in the same update; a picture leaves the same way for all of
 * them and keeps showing what was there. Nothing of the layer stays mounted,
 * so the page behind is usable at once.
 */
export function playExit(layer: HTMLElement) {
  const host = layer.parentElement
  if (!host || !('getAnimations' in layer)) return
  const picture = layer.cloneNode(true) as HTMLElement
  const restoreScroll = copyVisibleState(layer, picture)
  picture.removeAttribute('open')
  picture.setAttribute('aria-hidden', 'true')
  picture.inert = true
  // Styles inside an SVG refer to its ids; everything else must not be found.
  picture
    .querySelectorAll('[id]:not(svg, svg *)')
    .forEach((node) => node.removeAttribute('id'))

  // The microtask runs after the commit and before the next paint.
  queueMicrotask(() => {
    // Strict Mode replays effects without removing the layer.
    if (layer.isConnected || !host.isConnected) return
    const surfaces = new Set<Element | null>(picture.querySelectorAll(SURFACES))
    if (picture.matches(SURFACES)) surfaces.add(picture)
    surfaces.forEach((node) => {
      node?.removeAttribute('data-open')
      node?.setAttribute('data-ending-style', '')
    })
    host.append(picture)
    restoreScroll()
    const exits: Promise<unknown>[] = []
    for (const animation of picture.getAnimations({ subtree: true })) {
      const { effect } = animation
      if (effect instanceof KeyframeEffect && surfaces.has(effect.target))
        exits.push(animation.finished)
      // Content that entered with an animation must not enter again.
      else animation.cancel()
    }
    // Reduced motion leaves nothing to wait for, so the picture never shows.
    void Promise.allSettled(exits).then(() => picture.remove())
  })
}
