/** Performance mark left when idle work starts; see `whenIdle`. */
export const IDLE_WORK_MARK = 'idle-work'

/** No resource may finish for this long before a page counts as loaded. */
const QUIET_MS = 1000

/**
 * Runs a task once the main thread has nothing more urgent to do. With a
 * `timeout` it runs after that long at the latest, idle or not. Returns a
 * function that cancels a task not yet run. Browsers without
 * `requestIdleCallback` get a short timer instead.
 *
 * Each run leaves an `idle-work` performance mark, so what it fetches can be
 * told apart from what the page needed to load (the perf harness counts the
 * two separately).
 */
export function whenIdle(task: () => void, timeout?: number): () => void {
  const run = () => {
    performance.mark(IDLE_WORK_MARK)
    task()
  }
  if (typeof window.requestIdleCallback === 'function') {
    const handle = window.requestIdleCallback(
      run,
      timeout === undefined ? undefined : { timeout },
    )
    return () => window.cancelIdleCallback(handle)
  }
  const handle = window.setTimeout(run, 200)
  return () => window.clearTimeout(handle)
}

/**
 * Runs speculative work (warming up code a visitor may need next) once the
 * page has finished loading: the document has loaded, no resource has
 * finished for a second, and the main thread is idle. Returns a function that
 * cancels a task not yet run.
 *
 * An idle main thread is not enough on its own. While a page waits for its
 * own code and data the thread is idle too, and work started then competes
 * with them for the connection and delays what the visitor is waiting for
 * (measured on a throttled profile: the largest paint of the Search and Agent
 * pages came 1 to 2 seconds later). Hence no deadline either: on a busy page
 * the work waits. Nuxt starts its link prefetching the same way, in an idle
 * callback without a timeout once the app is ready.
 */
export function whenSettled(task: () => void): () => void {
  let timer: number | undefined
  let observer: PerformanceObserver | undefined
  let cancelIdle: (() => void) | undefined

  const settled = () => {
    observer?.disconnect()
    cancelIdle = whenIdle(task)
  }
  const wait = () => {
    window.clearTimeout(timer)
    timer = window.setTimeout(settled, QUIET_MS)
  }
  const start = () => {
    try {
      // Every resource that finishes restarts the quiet period.
      observer = new PerformanceObserver(wait)
      observer.observe({ type: 'resource' })
    } catch {
      // No resource timing in this browser: the quiet period alone decides.
      observer = undefined
    }
    wait()
  }

  if (document.readyState === 'complete') start()
  else window.addEventListener('load', start, { once: true })

  return () => {
    window.removeEventListener('load', start)
    window.clearTimeout(timer)
    observer?.disconnect()
    cancelIdle?.()
  }
}

interface NetworkInformation {
  saveData?: boolean
  effectiveType?: string
}

/** Data saver on, or a 2G-class connection: fetch nothing speculatively. */
export function prefersLessData(): boolean {
  const connection = (
    navigator as Navigator & { connection?: NetworkInformation }
  ).connection
  return (
    connection?.saveData === true ||
    /(^|-)2g$/.test(connection?.effectiveType ?? '')
  )
}
