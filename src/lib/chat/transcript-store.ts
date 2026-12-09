import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'

/**
 * How long a deferred write waits when no animation frame comes: a hidden tab
 * or an embedded pane that is not drawn still has to show the answer when it
 * returns, and timers keep firing there.
 */
const NO_FRAME_FALLBACK_MS = 120

export interface TranscriptMessage {
  id: string
}

/** What the interface shows. Unchanged messages keep their identity. */
export interface TranscriptState<T extends TranscriptMessage> {
  messages: T[]
  /** The same array as long as the sequence of ids is the same. */
  ids: readonly string[]
  byId: ReadonlyMap<string, T>
}

export type TranscriptUpdate<T> = T[] | ((previous: T[]) => T[])

export interface TranscriptWriteOptions {
  /**
   * For streamed chunks: the write is kept at once but shown with the next
   * animation frame, so several chunks inside one frame render once. Any
   * write without it shows everything immediately.
   */
  defer?: boolean
}

/**
 * The messages of the conversation a chat surface shows. Rows subscribe to
 * their own message and the list to the ids, so a streamed chunk renders the
 * one answer it belongs to instead of the whole page.
 */
export interface TranscriptStore<T extends TranscriptMessage> {
  /** The latest messages, including deferred writes not shown yet. */
  getMessages: () => T[]
  setMessages: (
    update: TranscriptUpdate<T>,
    options?: TranscriptWriteOptions,
  ) => void
  /** Subscribe through `useTranscript` and its siblings. */
  shown: StoreApi<TranscriptState<T>>
  /** Drops a pending deferred notification, e.g. when the surface unmounts. */
  dispose: () => void
}

function snapshot<T extends TranscriptMessage>(
  messages: T[],
  previous: TranscriptState<T> | null,
): TranscriptState<T> {
  const sameIds =
    previous !== null &&
    previous.ids.length === messages.length &&
    messages.every((message, index) => message.id === previous.ids[index])
  return {
    messages,
    ids: sameIds ? previous.ids : messages.map((message) => message.id),
    byId: new Map(messages.map((message) => [message.id, message])),
  }
}

export function createTranscriptStore<T extends TranscriptMessage>(
  initial: T[] = [],
): TranscriptStore<T> {
  let latest = initial
  const shown = createStore<TranscriptState<T>>(() => snapshot(initial, null))
  let frame: number | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  const cancel = () => {
    if (frame !== undefined) cancelAnimationFrame(frame)
    if (timer !== undefined) clearTimeout(timer)
    frame = undefined
    timer = undefined
  }
  const show = () => {
    cancel()
    const previous = shown.getState()
    if (previous.messages !== latest)
      shown.setState(snapshot(latest, previous), true)
  }
  const schedule = () => {
    if (timer !== undefined) return
    if (typeof requestAnimationFrame === 'function')
      frame = requestAnimationFrame(show)
    timer = setTimeout(show, NO_FRAME_FALLBACK_MS)
  }

  return {
    getMessages: () => latest,
    setMessages(update, { defer = false } = {}) {
      const next = typeof update === 'function' ? update(latest) : update
      if (next !== latest) {
        latest = next
        if (defer) schedule()
      }
      // An immediate write also shows whatever was still waiting for a frame.
      if (!defer) show()
    },
    shown,
    dispose: cancel,
  }
}

/** Subscribes to a part of the shown transcript; `selector` must return a stable value. */
export function useTranscript<T extends TranscriptMessage, R>(
  transcript: TranscriptStore<T>,
  selector: (state: TranscriptState<T>) => R,
): R {
  return useStore(transcript.shown, selector)
}

export function useTranscriptIds<T extends TranscriptMessage>(
  transcript: TranscriptStore<T>,
): readonly string[] {
  return useStore(transcript.shown, (state) => state.ids)
}

export function useTranscriptMessage<T extends TranscriptMessage>(
  transcript: TranscriptStore<T>,
  id: string,
): T | undefined {
  return useStore(transcript.shown, (state) => state.byId.get(id))
}

/**
 * Wraps a selector that builds a new value on every call (a list of turns, a
 * pair of fields) so it returns the previous one while `isEqual` holds. A
 * streamed chunk then leaves the subscriber alone unless its part changed.
 */
export function stableSelector<S, R>(
  selector: (state: S) => R,
  isEqual: (previous: R, next: R) => boolean,
): (state: S) => R {
  let has = false
  let last: R
  return (state) => {
    const next = selector(state)
    if (has && isEqual(last, next)) return last
    has = true
    last = next
    return next
  }
}
