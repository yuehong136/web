/** Longer than the library waits before it runs what it has scheduled. */
const SCHEDULED = 400

/**
 * Whenever its sheet changes, @js-preview/excel makes the inputs in it
 * read-only and then blurs whatever has the focus, anywhere on the page: the
 * composer, or the pager that brought the reader here. This takes over the
 * first part and leaves the focus alone. Returns how to stop.
 */
export function guardFocus(
  container: HTMLElement,
  previewer: object,
): () => void {
  const readOnly = () =>
    container.querySelectorAll('input').forEach((input) => {
      input.readOnly = true
    })
  const observer = new MutationObserver(readOnly)
  observer.observe(container, { childList: true, subtree: true })
  readOnly()
  if ('observer' in previewer && previewer.observer instanceof MutationObserver)
    previewer.observer.disconnect()

  // One run is scheduled from the start; give back what it takes.
  const restore = ({ target }: FocusEvent) =>
    queueMicrotask(() => {
      if (
        document.activeElement === document.body &&
        target instanceof HTMLElement
      )
        target.focus({ preventScroll: true })
    })
  document.addEventListener('focusout', restore)
  const release = () => document.removeEventListener('focusout', restore)
  const timer = setTimeout(release, SCHEDULED)
  return () => {
    observer.disconnect()
    clearTimeout(timer)
    release()
  }
}
