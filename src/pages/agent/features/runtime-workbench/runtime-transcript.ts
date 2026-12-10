import { useEffect, useLayoutEffect, useState } from 'react'
import {
  createTranscriptStore,
  useTranscript,
  type TranscriptStore,
  type TranscriptUpdate,
  type TranscriptWriteOptions,
} from '@/lib/chat/transcript-store'
import type { RuntimeMessage } from './types'
import { splitRuntimeMessages, type RuntimeRowCache } from './wait-messages'

/** The rows of a runtime chat, each subscribed to by its own key. */
export type RuntimeRows = TranscriptStore<RuntimeMessage>

/**
 * A question and its answer can carry the same server id, and stored
 * messages can lack one, so a row is named by role and id as the list was
 * keyed before.
 */
const runtimeRowKey = (message: RuntimeMessage, index: number) =>
  `${message.role}_${message.id || index}`

export const createRuntimeRows = (
  initial: RuntimeMessage[] = [],
): RuntimeRows => createTranscriptStore(initial, runtimeRowKey)

/**
 * The messages of one Agent conversation. The run writes its own messages;
 * the interface reads `rows`, where an answer that then asks for input shows
 * as two rows. Rows keep their identity while their message is unchanged, so
 * a streamed chunk renders the one answer it belongs to.
 */
export interface RuntimeTranscript {
  /** The run's messages, including writes still waiting for a frame. */
  getMessages: () => RuntimeMessage[]
  setMessages: (
    update: TranscriptUpdate<RuntimeMessage>,
    options?: TranscriptWriteOptions,
  ) => void
  updateMessage: (
    id: string,
    change: (message: RuntimeMessage) => RuntimeMessage,
    options?: TranscriptWriteOptions,
  ) => void
  rows: RuntimeRows
  dispose: () => void
}

export function createRuntimeTranscript(
  initial: RuntimeMessage[] = [],
): RuntimeTranscript {
  const cache: RuntimeRowCache = new WeakMap()
  let messages = initial
  const rows = createRuntimeRows(splitRuntimeMessages(messages, cache))

  const setMessages: RuntimeTranscript['setMessages'] = (update, options) => {
    const next = typeof update === 'function' ? update(messages) : update
    const changed = next !== messages
    messages = next
    // An unchanged immediate write still shows what waited for a frame.
    rows.setMessages(
      (shown) => (changed ? splitRuntimeMessages(next, cache) : shown),
      options,
    )
  }

  return {
    getMessages: () => messages,
    setMessages,
    updateMessage: (id, change, options) =>
      setMessages(
        (previous) =>
          previous.some((message) => message.id === id)
            ? previous.map((message) =>
                message.id === id ? change(message) : message,
              )
            : previous,
        options,
      ),
    rows,
    dispose: rows.dispose,
  }
}

/**
 * The transcript of the current scope (a canvas, a share link, a selected
 * session). Another scope starts from an empty transcript of its own, so
 * nothing of the previous conversation can be drawn or written into it.
 */
export function useRuntimeTranscript(scope: unknown): RuntimeTranscript {
  const [owned, setOwned] = useState(() => ({
    scope,
    transcript: createRuntimeTranscript(),
  }))
  let current = owned
  if (!Object.is(owned.scope, scope)) {
    current = { scope, transcript: createRuntimeTranscript() }
    setOwned(current)
  }
  const { transcript } = current
  useEffect(() => () => transcript.dispose(), [transcript])
  return transcript
}

/** How many messages the run holds: an input prompt belongs to its answer. */
export const useRuntimeMessageCount = (rows: RuntimeRows) =>
  useTranscript(
    rows,
    (state) =>
      state.messages.filter((message) => !message.sourceMessageId).length,
  )

/** The newest row waits for the reader's input, so the composer rests. */
export const useRuntimeAwaitsInput = (rows: RuntimeRows) =>
  useTranscript(rows, (state) =>
    Boolean(state.messages.at(-1)?.awaitingInputs?.length),
  )

/** The newest question, which the viewport keeps in view while it is answered. */
export const useRuntimeLastQuestionId = (rows: RuntimeRows) =>
  useTranscript(
    rows,
    (state) =>
      state.messages.findLast((message) => message.role === 'user')?.id,
  )

/**
 * The rows without an answer that is still being written, for a surface that
 * shows an answer only once it is complete. Off, it is `rows` itself.
 */
export function useSettledRuntimeRows(
  rows: RuntimeRows,
  enabled: boolean,
): RuntimeRows {
  const [settled] = useState(() => createRuntimeRows())
  // Before paint, so rows of another conversation are never drawn.
  useLayoutEffect(() => {
    if (!enabled) return
    const show = () =>
      settled.setMessages(
        rows.shown
          .getState()
          .messages.filter(
            (message) => message.role !== 'assistant' || !message.isStreaming,
          ),
      )
    show()
    return rows.shown.subscribe(show)
  }, [enabled, rows, settled])
  return enabled ? settled : rows
}
