import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  HIGHLIGHT_BOOT_TIMEOUT_MS,
  HIGHLIGHT_HANG_TIMEOUT_MS,
  HIGHLIGHT_RETRY_MAX_MS,
  HIGHLIGHT_RETRY_MIN_MS,
  createHighlightClient,
  type OpenHighlightTransport,
} from '../code-highlight-client'
import type {
  HighlightRequest,
  HighlightResponse,
  HighlightedCode,
} from '../code-highlight-protocol'

const tree = { type: 'root', children: [] } as HighlightedCode['tree']

/** Workers as the client opens them, each driven by hand. */
function workers() {
  const opened: {
    sent: HighlightRequest[]
    closed: boolean
    respond(response: HighlightResponse): void
    fail(): void
  }[] = []
  const open: OpenHighlightTransport = ({ onResponse, onFailure }) => {
    const worker = {
      sent: [] as HighlightRequest[],
      closed: false,
      respond: onResponse,
      fail: onFailure,
    }
    opened.push(worker)
    return {
      send: (request) => worker.sent.push(request),
      close: () => {
        worker.closed = true
      },
    }
  }
  return { opened, open }
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

it('starts the worker with the first request and answers by id', async () => {
  const { opened, open } = workers()
  const client = createHighlightClient(open, Date.now)
  expect(opened).toHaveLength(0)

  const first = client.highlight('a', 'ts')
  const second = client.highlight('b', 'unknown')
  expect(opened).toHaveLength(1)
  expect(opened[0].sent).toEqual([
    { id: 1, code: 'a', language: 'ts' },
    { id: 2, code: 'b', language: 'unknown' },
  ])

  // Answers come in the worker's order, not the order asked.
  opened[0].respond({ id: 2, language: 'text', tree })
  opened[0].respond({ id: 1, language: 'ts', tree })
  expect(await second).toEqual({ language: 'text', tree })
  expect(await first).toEqual({ language: 'ts', tree })
  expect(opened).toHaveLength(1)
})

it('answers with nothing for a block the worker could not highlight and keeps the worker', async () => {
  const { opened, open } = workers()
  const client = createHighlightClient(open, Date.now)
  const failed = client.highlight('a', 'ts')
  opened[0].respond({ id: 1, error: 'grammar did not load' })
  expect(await failed).toBeNull()

  const next = client.highlight('b', 'ts')
  expect(opened).toHaveLength(1)
  opened[0].respond({ id: 2, language: 'ts', tree })
  expect(await next).toEqual({ language: 'ts', tree })
})

it('answers with nothing where there is no worker', async () => {
  const client = createHighlightClient(null)
  expect(await client.highlight('a', 'ts')).toBeNull()
})

it('ends a worker that fails, answers what waited with nothing, and starts another after a pause', async () => {
  const { opened, open } = workers()
  const client = createHighlightClient(open, Date.now)
  const waiting = [client.highlight('a', 'ts'), client.highlight('b', 'ts')]
  opened[0].fail()
  expect(await Promise.all(waiting)).toEqual([null, null])
  expect(opened[0].closed).toBe(true)

  // No worker is started during the pause: the block is plain at once.
  vi.advanceTimersByTime(HIGHLIGHT_RETRY_MIN_MS - 1)
  expect(await client.highlight('c', 'ts')).toBeNull()
  expect(opened).toHaveLength(1)

  vi.advanceTimersByTime(1)
  const retried = client.highlight('d', 'ts')
  expect(opened).toHaveLength(2)
  const [{ id }] = opened[1].sent
  // What the ended worker still reports is not taken for the new one's.
  opened[0].respond({ id, language: 'text', tree })
  opened[0].fail()
  expect(opened[1].closed).toBe(false)
  opened[1].respond({ id, language: 'ts', tree })
  expect(await retried).toEqual({ language: 'ts', tree })
})

it('doubles the pause with each failure in a row, up to a limit, and forgets it after an answer', async () => {
  const { opened, open } = workers()
  const client = createHighlightClient(open, Date.now)
  const failOnce = async () => {
    const asked = client.highlight('a', 'ts')
    opened.at(-1)!.fail()
    await asked
  }
  /** Whether a request made now starts a worker. */
  const starts = () => {
    const before = opened.length
    void client.highlight('probe', 'ts')
    return opened.length > before
  }

  await failOnce()
  for (const pause of [
    HIGHLIGHT_RETRY_MIN_MS,
    HIGHLIGHT_RETRY_MIN_MS * 2,
    HIGHLIGHT_RETRY_MIN_MS * 4,
  ]) {
    vi.advanceTimersByTime(pause - 1)
    expect(starts()).toBe(false)
    vi.advanceTimersByTime(1)
    expect(starts()).toBe(true)
    opened.at(-1)!.fail()
  }
  // Many failures later the pause is the limit, not longer.
  for (let failure = 0; failure < 8; failure++) {
    vi.advanceTimersByTime(HIGHLIGHT_RETRY_MAX_MS)
    expect(starts()).toBe(true)
    opened.at(-1)!.fail()
  }
  vi.advanceTimersByTime(HIGHLIGHT_RETRY_MAX_MS - 1)
  expect(starts()).toBe(false)
  vi.advanceTimersByTime(1)

  // An answer: the next failure is followed by the shortest pause again.
  const answered = client.highlight('a', 'ts')
  const worker = opened.at(-1)!
  worker.respond({ id: worker.sent.at(-1)!.id, language: 'ts', tree })
  await answered
  await failOnce()
  vi.advanceTimersByTime(HIGHLIGHT_RETRY_MIN_MS)
  expect(starts()).toBe(true)
})

it('gives up on a worker that never answers, later on one that has gone silent', async () => {
  const { opened, open } = workers()
  const client = createHighlightClient(open, Date.now)

  // Starting: the script and a grammar are still downloading.
  const first = client.highlight('a', 'ts')
  vi.advanceTimersByTime(HIGHLIGHT_BOOT_TIMEOUT_MS - 1)
  expect(opened[0].closed).toBe(false)
  opened[0].respond({ id: 1, language: 'ts', tree })
  await first

  // Nothing waits: no timer runs, however long the page is left alone.
  vi.advanceTimersByTime(HIGHLIGHT_BOOT_TIMEOUT_MS * 10)
  expect(opened[0].closed).toBe(false)

  // It has answered before, so silence is noticed sooner. Every answer
  // counts: the time runs from the last one, not from each request.
  const second = client.highlight('b', 'ts')
  const third = client.highlight('c', 'ts')
  vi.advanceTimersByTime(HIGHLIGHT_HANG_TIMEOUT_MS - 1)
  opened[0].respond({ id: 2, language: 'ts', tree })
  await second
  vi.advanceTimersByTime(HIGHLIGHT_HANG_TIMEOUT_MS - 1)
  expect(opened[0].closed).toBe(false)
  vi.advanceTimersByTime(1)
  expect(opened[0].closed).toBe(true)
  expect(await third).toBeNull()
})

it('gives up on a worker that does not start in time', async () => {
  const { opened, open } = workers()
  const client = createHighlightClient(open, Date.now)
  const asked = client.highlight('a', 'ts')
  vi.advanceTimersByTime(HIGHLIGHT_BOOT_TIMEOUT_MS)
  expect(await asked).toBeNull()
  expect(opened[0].closed).toBe(true)
})

it('answers with nothing when the worker cannot be created or written to', async () => {
  const refused = createHighlightClient(() => {
    throw new Error('blocked by the content security policy')
  }, Date.now)
  expect(await refused.highlight('a', 'ts')).toBeNull()

  let closed = false
  const broken = createHighlightClient(
    () => ({
      send() {
        throw new Error('could not be cloned')
      },
      close() {
        closed = true
      },
    }),
    Date.now,
  )
  expect(await broken.highlight('a', 'ts')).toBeNull()
  expect(closed).toBe(true)
})

it('answers what waits with nothing when it is disposed', async () => {
  const { opened, open } = workers()
  const client = createHighlightClient(open, Date.now)
  const asked = client.highlight('a', 'ts')
  client.dispose()
  expect(await asked).toBeNull()
  expect(opened[0].closed).toBe(true)
  // Disposing is not a failure: the next request starts a worker at once.
  void client.highlight('b', 'ts')
  expect(opened).toHaveLength(2)
})
