import type {
  HighlightRequest,
  HighlightResponse,
  HighlightedCode,
} from '@/components/chat/code-highlight-protocol'

/** The worker as the client uses it; a test opens its own. */
export interface HighlightTransport {
  send(request: HighlightRequest): void
  close(): void
}
export type OpenHighlightTransport = (handlers: {
  onResponse(response: HighlightResponse): void
  /** The worker failed to start, crashed, or sent what cannot be read. */
  onFailure(): void
}) => HighlightTransport

// A silent worker is given up on. The first answer waits for the worker's
// script and a grammar to download, later ones only for a grammar.
export const HIGHLIGHT_BOOT_TIMEOUT_MS = 60_000
export const HIGHLIGHT_HANG_TIMEOUT_MS = 15_000
// After a failure the next worker is not started at once.
export const HIGHLIGHT_RETRY_MIN_MS = 2_000
export const HIGHLIGHT_RETRY_MAX_MS = 60_000

/**
 * Asks a worker to highlight code. The worker is started by the first
 * request. Whatever goes wrong, the answer is `null` and the block is shown
 * as plain text: a block is never left waiting, and nothing is highlighted
 * on the main thread instead. A worker that fails or falls silent is ended
 * with everything that waits on it, and a later request starts another one
 * after a pause that doubles with each failure in a row.
 */
export function createHighlightClient(
  open: OpenHighlightTransport | null,
  now: () => number = () => performance.now(),
) {
  let transport: HighlightTransport | null = null
  let answered = false
  let lastId = 0
  let failures = 0
  let retryAt = 0
  let watchdog: ReturnType<typeof setTimeout> | undefined
  const waiting = new Map<number, (result: HighlightedCode | null) => void>()

  const stop = () => {
    clearTimeout(watchdog)
    watchdog = undefined
    transport?.close()
    transport = null
    const resolvers = [...waiting.values()]
    waiting.clear()
    for (const resolve of resolvers) resolve(null)
  }
  const fail = () => {
    retryAt =
      now() +
      Math.min(HIGHLIGHT_RETRY_MAX_MS, HIGHLIGHT_RETRY_MIN_MS * 2 ** failures)
    failures += 1
    stop()
  }
  /** Runs for as long as something waits; every answer starts it again. */
  const watch = () => {
    clearTimeout(watchdog)
    watchdog = waiting.size
      ? setTimeout(
          fail,
          answered ? HIGHLIGHT_HANG_TIMEOUT_MS : HIGHLIGHT_BOOT_TIMEOUT_MS,
        )
      : undefined
  }
  const start = (opener: OpenHighlightTransport) => {
    answered = false
    // A worker that was ended can still report: only the current one counts.
    let own: HighlightTransport | null = null
    const current = () => own !== null && own === transport
    own = opener({
      onResponse(response) {
        if (!current()) return
        const resolve = waiting.get(response.id)
        if (!resolve) return
        waiting.delete(response.id)
        answered = true
        failures = 0
        watch()
        resolve(
          'tree' in response
            ? { language: response.language, tree: response.tree }
            : null,
        )
      },
      onFailure() {
        if (current()) fail()
      },
    })
    transport = own
  }

  return {
    highlight(code: string, language: string): Promise<HighlightedCode | null> {
      if (!open) return Promise.resolve(null)
      if (!transport) {
        if (now() < retryAt) return Promise.resolve(null)
        try {
          start(open)
        } catch {
          fail()
          return Promise.resolve(null)
        }
      }
      const id = ++lastId
      return new Promise((resolve) => {
        waiting.set(id, resolve)
        if (waiting.size === 1) watch()
        try {
          transport?.send({ id, code, language })
        } catch {
          fail()
        }
      })
    },
    /** Ends the worker; what waits is answered with `null`. */
    dispose: stop,
  }
}

const openWorker: OpenHighlightTransport = ({ onResponse, onFailure }) => {
  const worker = new Worker(
    new URL('./code-highlight.worker.ts', import.meta.url),
    { type: 'module', name: 'code-highlight' },
  )
  worker.onmessage = (event: MessageEvent<HighlightResponse>) =>
    onResponse(event.data)
  worker.onerror = onFailure
  worker.onmessageerror = onFailure
  return {
    send: (request) => worker.postMessage(request),
    close: () => worker.terminate(),
  }
}

// One worker for the page, shared by every code block.
const client = createHighlightClient(
  typeof Worker === 'undefined' ? null : openWorker,
)

export const highlightInWorker = client.highlight
