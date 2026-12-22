// Vite waits for lifecycle listeners. A dev-server locale edit can trigger a
// full reload even when the editor component itself supports Fast Refresh.
type Gate = () => Promise<void>
type Events = 'vite:beforeUpdate' | 'vite:beforeFullReload'
interface Refresh {
  on: (event: Events, handler: Gate) => void
  off: (event: Events, handler: Gate) => void
}
export function deferRefresh(hot: Refresh | undefined) {
  if (!hot) return
  const { promise, resolve } = Promise.withResolvers<void>()
  const pending = () => promise
  hot.on('vite:beforeUpdate', pending)
  hot.on('vite:beforeFullReload', pending)
  return () => {
    hot.off('vite:beforeUpdate', pending)
    hot.off('vite:beforeFullReload', pending)
    resolve()
  }
}
