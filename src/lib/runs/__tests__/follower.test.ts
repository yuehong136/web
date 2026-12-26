import assert from 'node:assert/strict'
import test from 'node:test'
import { APIError } from '@/api/client-types'
import type { EventPage, RunEventEnvelope } from '../contract.generated'
import { RunFollower, type FollowerOptions, type RunView } from '../follower'
import { applyEvent, emptyProjection, EventGap } from '../projection'

const event = (
  seq: number,
  type: string,
  data: RunEventEnvelope['data'] = {},
): RunEventEnvelope => ({
  v: 2,
  event_id: `event${seq}`,
  run_id: 'run1',
  thread_id: 'thread1',
  turn_id: 'turn1',
  created_at: `2026-12-25T08:00:0${seq % 10}+00:00`,
  seq,
  type,
  data,
})
const FORM = {
  interaction_id: 'wait1',
  revision: 1,
  expires_at: '2026-12-25T09:00:00+00:00',
  forms: { form: { name: { type: 'line', optional: false } } },
}
const HISTORY = [
  event(1, 'run.accepted'),
  event(2, 'run.queued'),
  event(3, 'run.started', { stage: 'graph' }),
  event(4, 'interaction.required', FORM),
  event(5, 'interaction.submitted'),
  event(6, 'run.queued'),
  event(7, 'run.started', { stage: 'graph' }),
  event(8, 'message.snapshot', { parts: [{ type: 'text', text: 'done' }] }),
  event(9, 'run.completed', { snapshot_seq: 8 }),
]

/** A server whose log grows, and whose streams can be cut at any time. */
class Server {
  written = 0
  pages: number[] = []
  streams: number[] = []
  private readonly open = new Set<ReadableStreamDefaultController<Uint8Array>>()
  /** Thrown by the next requests, one each. */
  readonly trouble: { events: Error[]; stream: Error[] } = {
    events: [],
    stream: [],
  }

  constructor(readonly log: RunEventEnvelope[] = HISTORY) {}

  get listening(): number {
    return this.open.size
  }

  write(count: number): void {
    const news = this.log.slice(this.written, this.written + count)
    this.written += count
    for (const item of news) this.push(item)
    if (this.written >= this.log.length) this.cut()
  }

  push(item: RunEventEnvelope): void {
    const text = `id: ${item.seq}\nevent: ${item.type}\ndata: ${JSON.stringify(item)}\n\n`
    for (const one of this.open) one.enqueue(new TextEncoder().encode(text))
  }

  cut(): void {
    for (const one of this.open) one.close()
    this.open.clear()
  }

  readonly events = async (
    _run: string,
    after: number,
    signal: AbortSignal,
  ): Promise<EventPage> => {
    signal.throwIfAborted()
    this.pages.push(after)
    const error = this.trouble.events.shift()
    if (error) throw error
    const events = this.log.slice(after, Math.min(this.written, after + 4))
    return {
      events,
      cursor: events.at(-1)?.seq ?? after,
      last_event_seq: this.written,
      terminal: this.written >= this.log.length,
    }
  }

  readonly stream = async (
    _run: string,
    after: number,
    signal: AbortSignal,
  ): Promise<Response> => {
    signal.throwIfAborted()
    this.streams.push(after)
    const error = this.trouble.stream.shift()
    if (error) throw error
    let own: ReadableStreamDefaultController<Uint8Array>
    const body = new ReadableStream<Uint8Array>({
      start: (controller) => {
        own = controller
        this.open.add(controller)
      },
      cancel: () => {
        this.open.delete(own)
      },
    })
    return new Response(body, {
      headers: { 'content-type': 'text/event-stream' },
    })
  }
}

async function until(done: () => boolean, what: string): Promise<void> {
  for (let turn = 0; turn < 400; turn += 1) {
    if (done()) return
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  assert.fail(`never happened: ${what}`)
}

function follow(server: Server, options: FollowerOptions = {}) {
  const page = { visible: true, look: () => {} }
  const pauses: number[] = []
  const follower = new RunFollower('run1', {
    api: server,
    isVisible: () => page.visible,
    onVisibility: (listener) => {
      page.look = listener
      return () => {}
    },
    sleep: (ms, signal) => {
      pauses.push(ms)
      return ms < 60_000
        ? Promise.resolve()
        : new Promise((resolve) =>
            signal.addEventListener('abort', () => resolve(), { once: true }),
          )
    },
    ...options,
  })
  const seen: RunView[] = []
  const stop = follower.subscribe(() => seen.push(follower.getView()))
  return { follower, seen, stop, page, pauses, view: follower.getView }
}

test('history comes in pages, then a stream goes on behind it', async () => {
  const server = new Server()
  server.written = 6
  const { view, seen, stop } = follow(server)
  await until(() => view().connection === 'live', 'live')
  assert.deepEqual([server.pages, server.streams], [[0, 4], [6]])
  server.write(1)
  await until(() => view().status === 'running', 'running')
  server.write(2)
  await until(() => view().connection === 'ended', 'ended')
  assert.equal(view().answer, 'done')
  assert.equal(view().status, 'completed')
  assert.equal(view().endedAt, HISTORY[8].created_at)
  const cursors = seen.map((one) => one.cursor)
  assert.deepEqual(
    cursors,
    [...cursors].sort((a, b) => a - b),
  )
  stop()
})

test('cutting the stream before and after every event loses nothing', async () => {
  const server = new Server()
  const { view, stop, seen } = follow(server)
  for (let seq = 1; seq <= HISTORY.length; seq += 1) {
    await until(() => server.listening === 1, `stream before ${seq}`)
    server.cut()
    await until(() => server.listening === 1, `stream after the cut ${seq}`)
    server.write(1)
    await until(() => view().cursor === seq, `event ${seq}`)
  }
  await until(() => view().connection === 'ended', 'ended')
  assert.equal(view().answer, 'done')
  // Losing a connection is not something that happened to the run.
  assert.ok(seen.every((one) => one.status !== 'failed'))
  stop()
})

test('a repeated event changes nothing and a missing one starts over', async () => {
  const server = new Server()
  server.written = 3
  const { view, stop } = follow(server)
  await until(() => view().connection === 'live', 'live')
  server.push(HISTORY[1])
  server.push(HISTORY[2])
  server.written = 5
  server.push(HISTORY[4])
  await until(() => view().cursor === 5, 'caught up')
  assert.equal(server.pages.filter((after) => after === 0).length, 2)
  assert.equal(view().status, 'queued')
  stop()
})

test('without a free stream it asks again and again', async () => {
  const server = new Server()
  server.written = 3
  const busy = new APIError(429, 'RUN_CAPACITY_EXCEEDED', 'busy')
  server.trouble.stream.push(busy, busy, busy)
  const { view, seen, stop, pauses } = follow(server)
  await until(() => view().connection === 'live', 'live')
  assert.ok(seen.some((one) => one.connection === 'polling'))
  assert.ok(seen.every((one) => one.connection !== 'retrying'))
  assert.deepEqual(pauses, [4000, 4000, 4000])
  stop()
})

test('one failure is ordinary and only the next one is shown', async () => {
  const server = new Server()
  server.written = 3
  const { view, seen, stop } = follow(server)
  await until(() => view().connection === 'live', 'live')
  // A stream that brought something worked, however soon it is lost.
  server.write(1)
  await until(() => view().cursor === 4, 'news')
  server.trouble.events.push(new TypeError('fetch failed'))
  server.cut()
  await until(() => server.listening === 1, 'stream again')
  assert.ok(seen.every((one) => one.connection !== 'retrying'))
  server.trouble.events.push(
    new TypeError('fetch failed'),
    new APIError(502, 'HTTP_ERROR', 'bad gateway'),
  )
  server.cut()
  await until(
    () => seen.some((one) => one.connection === 'retrying'),
    'retrying',
  )
  await until(() => view().connection === 'live', 'live again')
  assert.equal(view().status, 'waiting_input')
  stop()
})

for (const [status, code, connection] of [
  [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
  [404, 'RUN_NOT_FOUND', 'gone'],
] as const)
  test(`after ${status} it stops and keeps what it has`, async () => {
    const server = new Server()
    server.written = 4
    const { view, stop } = follow(server)
    await until(() => view().connection === 'live', 'live')
    server.trouble.events.push(new APIError(status, code, 'no'))
    server.cut()
    await until(() => view().connection === connection, connection)
    assert.equal(view().waiting?.interaction_id, 'wait1')
    const asked = server.pages.length
    await new Promise((resolve) => setTimeout(resolve, 30))
    assert.equal(server.pages.length, asked)
    stop()
  })

test('a hidden page holds no stream and goes on where it was', async () => {
  const server = new Server()
  server.written = 3
  const { view, page, stop } = follow(server)
  await until(() => view().connection === 'live', 'live')
  page.visible = false
  page.look()
  await until(() => server.listening === 0, 'closed')
  await until(() => view().connection === 'paused', 'paused')
  server.write(2)
  assert.equal(view().cursor, 3)
  page.visible = true
  page.look()
  await until(() => view().cursor === 5 && server.listening === 1, 'back')
  assert.ok(server.pages.slice(1).every((after) => after >= 3))
  stop()
})

test('a stream that says nothing at all is given up', async () => {
  const server = new Server()
  server.written = 3
  const { view, stop } = follow(server, { silenceMs: 40 })
  await until(() => server.streams.length > 1, 'opened again')
  assert.equal(view().status, 'running')
  assert.ok(server.listening <= 1)
  stop()
  await until(() => server.listening === 0, 'closed')
})

test('a stream that is never answered is given up as well', async () => {
  const server = new Server()
  server.written = 3
  const signals: AbortSignal[] = []
  const api: FollowerOptions['api'] = {
    events: server.events,
    stream: (runId, after, signal) => {
      if (signals.push(signal) > 1) return server.stream(runId, after, signal)
      return new Promise((_, reject) =>
        signal.addEventListener('abort', () => reject(new Error('aborted'))),
      )
    },
  }
  const { view, stop } = follow(server, { silenceMs: 40, api })
  await until(() => server.listening === 1, 'opened again')
  assert.equal(signals[0].aborted, true)
  assert.equal(view().connection, 'live')
  stop()
})

test('nobody listening means no connection, and one more listener is no second one', async () => {
  const server = new Server()
  server.written = 3
  const { follower, stop } = follow(server)
  const second = follower.subscribe(() => {})
  await until(() => server.listening === 1, 'live')
  assert.equal(server.streams.length, 1)
  stop()
  assert.equal(server.listening, 1)
  second()
  await until(() => server.listening === 0, 'closed')
  // React mounts twice in development.
  const again = follower.subscribe(() => {})
  await until(() => server.listening === 1, 'again')
  again()
})

test('a newer kind of event is counted and otherwise left alone', () => {
  const before = applyEvent(emptyProjection, HISTORY[0])
  const after = applyEvent(before, event(2, 'usage.updated', { tokens: 3 }))
  assert.deepEqual(after, { ...before, cursor: 2 })
  assert.throws(() => applyEvent(before, HISTORY[2]), EventGap)
})

test('an unknown outcome keeps its counts and is not a failure', () => {
  const outcomes = { applied: 1, not_applied: 0, unknown: 1 }
  const start = HISTORY.slice(0, 3).reduce(applyEvent, emptyProjection)
  const ended = applyEvent(
    start,
    event(4, 'run.interrupted', { code: 'outcome_unknown', actions: outcomes }),
  )
  assert.deepEqual(
    [ended.status, ended.code, ended.outcomes],
    ['interrupted', 'outcome_unknown', outcomes],
  )
})
