import { APIError } from '@/api/client-types'
import { runsAPI } from '@/api/runs'
import { assertSSEResponse, readSSEStream } from '@/lib/streaming/transport'
import type { RunEventEnvelope } from './contract.generated'
import {
  applyEvent,
  emptyProjection,
  EventGap,
  isTerminal,
  type RunProjection,
} from './projection'

/** How the page hears about a run. It never says anything about the run. */
export type RunConnection =
  | 'loading'
  | 'live'
  /** Too many open streams, so it asks every few seconds instead. */
  | 'polling'
  | 'retrying'
  | 'paused'
  | 'ended'
  | 'signed-out'
  /** Deleted, or no longer visible to this person. */
  | 'gone'

export interface RunView extends RunProjection {
  connection: RunConnection
}

export interface FollowerOptions {
  api?: Pick<typeof runsAPI, 'events' | 'stream'>
  /** Whether anybody is looking. A hidden page holds no connection. */
  isVisible?: () => boolean
  onVisibility?: (listener: () => void) => () => void
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>
  /** A stream that says nothing for so long is dead, whatever it looks like. */
  silenceMs?: number
}

const POLL_MS = 4000
const BACKOFF_MS = [500, 1000, 2000, 4000, 8000, 15000]
/** A stream that ends sooner without an event did not work. */
const SHORT_MS = 2000
/** The server writes something at least every 15 seconds. */
const SILENCE_MS = 45_000

const sleepFor = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(finish, ms)
    function finish() {
      clearTimeout(timer)
      signal.removeEventListener('abort', finish)
      resolve()
    }
    signal.addEventListener('abort', finish, { once: true })
  })

const pageIsVisible = () => document.visibilityState !== 'hidden'
const onPageVisibility = (listener: () => void) => {
  document.addEventListener('visibilitychange', listener)
  window.addEventListener('online', listener)
  return () => {
    document.removeEventListener('visibilitychange', listener)
    window.removeEventListener('online', listener)
  }
}

/**
 * Keeps one run up to date from its numbered events.
 *
 * Every pass first reads what is missing, page by page, and then opens a
 * stream behind it. Losing the stream is therefore never more than a delay,
 * and the end of a stream is never taken for the end of the run.
 */
export class RunFollower {
  private view: RunView = { ...emptyProjection, connection: 'loading' }
  private readonly listeners = new Set<() => void>()
  private stopping?: AbortController
  /** Ends whatever the loop is waiting for, so that it looks again. */
  private nudge?: AbortController
  private readonly api: Pick<typeof runsAPI, 'events' | 'stream'>
  private readonly isVisible: () => boolean
  private readonly onVisibility: (listener: () => void) => () => void
  private readonly sleep: (ms: number, signal: AbortSignal) => Promise<void>
  private readonly silenceMs: number

  constructor(
    readonly runId: string,
    options: FollowerOptions = {},
  ) {
    this.api = options.api ?? runsAPI
    this.isVisible = options.isVisible ?? pageIsVisible
    this.onVisibility = options.onVisibility ?? onPageVisibility
    this.sleep = options.sleep ?? sleepFor
    this.silenceMs = options.silenceMs ?? SILENCE_MS
  }

  readonly getView = (): RunView => this.view

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    if (this.listeners.size === 1) this.start()
    return () => {
      this.listeners.delete(listener)
      if (this.listeners.size === 0) this.stop()
    }
  }

  /** Look now. After a command the news is already waiting at the server. */
  readonly refresh = (): void => {
    if (this.view.connection !== 'live') this.nudge?.abort()
  }

  private start(): void {
    const stopping = new AbortController()
    this.stopping = stopping
    const release = this.onVisibility(() => this.nudge?.abort())
    void this.loop(stopping.signal).finally(release)
  }

  private stop(): void {
    this.stopping?.abort()
    this.nudge?.abort()
  }

  private show(change: Partial<RunView>): void {
    const next = { ...this.view, ...change }
    if (
      next.cursor === this.view.cursor &&
      next.connection === this.view.connection
    )
      return
    this.view = next
    for (const listener of this.listeners) listener()
  }

  private async loop(stopped: AbortSignal): Promise<void> {
    let failures = 0
    let restarted = false
    while (!stopped.aborted) {
      const nudge = new AbortController()
      this.nudge = nudge
      // Only a hidden page has nothing to do. A nudge starts the next pass.
      if (!this.isVisible()) {
        if (!isTerminal(this.view.status)) this.show({ connection: 'paused' })
        await this.sleep(2 ** 30, nudge.signal)
        continue
      }
      try {
        if (await this.catchUp(nudge.signal)) {
          this.show({ connection: 'ended' })
          return
        }
        const { cursor } = this.view
        const opened = Date.now()
        await this.listen(nudge.signal)
        if (nudge.signal.aborted) continue
        const useless =
          this.view.cursor === cursor && Date.now() - opened < SHORT_MS
        failures = useless ? failures + 1 : 0
        restarted = false
      } catch (error) {
        if (stopped.aborted) return
        if (nudge.signal.aborted) continue
        const status = error instanceof APIError ? error.status : 0
        const code = error instanceof APIError ? error.code : ''
        if (status === 401) return this.show({ connection: 'signed-out' })
        if (status === 404) return this.show({ connection: 'gone' })
        if (status === 429) {
          failures = 0
          this.show({ connection: 'polling' })
          await this.sleep(POLL_MS, nudge.signal)
          continue
        }
        if (
          !restarted &&
          (error instanceof EventGap || code === 'CURSOR_CONFLICT')
        ) {
          // What is here does not fit the server. Read everything again.
          restarted = true
          this.view = { ...emptyProjection, connection: 'loading' }
          continue
        }
        failures += 1
      }
      if (failures > 0 && !stopped.aborted && !nudge.signal.aborted) {
        // One lost connection is ordinary. Only a second one is news.
        if (failures > 1) this.show({ connection: 'retrying' })
        const ms = BACKOFF_MS[Math.min(failures, BACKOFF_MS.length) - 1]
        await this.sleep(ms * (0.8 + Math.random() * 0.4), nudge.signal)
      }
    }
  }

  /** Reads pages until nothing is missing. True when the run has ended. */
  private async catchUp(signal: AbortSignal): Promise<boolean> {
    for (;;) {
      const page = await this.api.events(this.runId, this.view.cursor, signal)
      signal.throwIfAborted()
      this.apply(page.events)
      const { cursor } = this.view
      if (cursor >= page.last_event_seq) return page.terminal
      if (!page.events.length) throw new EventGap(cursor + 1, cursor)
    }
  }

  private async listen(signal: AbortSignal): Promise<void> {
    const closing = new AbortController()
    const either = AbortSignal.any([signal, closing.signal])
    let silence: ReturnType<typeof setTimeout> | undefined
    const heard = () => {
      clearTimeout(silence)
      silence = setTimeout(() => closing.abort(), this.silenceMs)
    }
    let audible: ReadableStream<Uint8Array> | undefined
    // A network can also fall silent before it has brought the first answer.
    heard()
    try {
      const response = await this.api.stream(
        this.runId,
        this.view.cursor,
        either,
      )
      await assertSSEResponse(response)
      signal.throwIfAborted()
      this.show({ connection: 'live' })
      audible = response.body?.pipeThrough(
        new TransformStream<Uint8Array, Uint8Array>({
          transform(chunk, controller) {
            heard()
            controller.enqueue(chunk)
          },
        }),
      )
      await readSSEStream<RunEventEnvelope>(new Response(audible), {
        signal: either,
        parseErrorMode: 'throw',
        onEvent: (event) => this.apply([event]),
      })
      if (closing.signal.aborted) throw new Error('The stream went silent')
    } finally {
      clearTimeout(silence)
      // An event that cannot be used leaves the rest of the stream unread.
      closing.abort()
      await audible?.cancel().catch(() => undefined)
    }
  }

  private apply(events: RunEventEnvelope[]): void {
    let state: RunProjection = this.view
    for (const event of events) state = applyEvent(state, event)
    this.show(state)
  }
}
