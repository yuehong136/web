/**
 * Has the browser ask before the tab closes or reloads, while closing it would
 * lose something. Each owner of unsaved work takes a guard of its own and says
 * when it is needed; `isUnsaved` can decide at the last moment instead.
 */
export function createTabGuard(isUnsaved = () => true) {
  // One listener per guard: a shared one would leave with the first owner.
  const ask = (event: BeforeUnloadEvent) => {
    // Electron has no dialog for this event: preventing it would only leave a
    // window that does not close.
    if (document.documentElement.dataset.clientRuntime === 'desktop') return
    if (isUnsaved()) event.preventDefault()
  }
  return (needed: boolean) => {
    if (needed) window.addEventListener('beforeunload', ask)
    else window.removeEventListener('beforeunload', ask)
  }
}
