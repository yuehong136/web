/**
 * 排队：回答生成期间写下的消息，在回答正常完成后依次发出。
 * 队列属于一段对话，只留在内存里；首页和探索各自持有，规则在这里统一。
 */
import type { RetrievalDepth } from '@/api/conversation'
import { useMemo } from 'react'
import { v4 as uuidv4 } from 'uuid'
import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'

/** A message written while an answer runs, waiting for its turn. */
export interface QueuedMessage {
  id: string
  text: string
  /** Capture the single-turn override before the next draft starts. */
  retrievalDepth?: RetrievalDepth
}

export interface MessageQueueState {
  items: QueuedMessage[]
  /** The answer before the queue failed or was stopped: the reader decides. */
  paused: boolean
}

/** The conversation a queue belongs to, as its page last set it up. */
export interface QueueTarget {
  /** Sends text the way the page would send it now; false when refused. */
  send: (
    text: string,
    retrievalDepth?: RetrievalDepth,
  ) => Promise<unknown> | false
  isRunning: () => boolean
  /** Stops the running answer; `advance` is called once it has ended. */
  stop: () => void
}

export interface MessageQueue {
  readonly state: StoreApi<MessageQueueState>
  connect: (target: QueueTarget) => void
  add: (text: string, retrievalDepth?: RetrievalDepth) => void
  /** Takes a message out of the queue; returns its text for the composer. */
  take: (id: string) => string | undefined
  clear: () => void
  /** Continues a paused queue, or lets it go on after the running answer. */
  resume: () => void
  /** Stops the running answer, if any, and sends this message right away. */
  sendNow: (id: string) => void
  /**
   * An answer has ended. The next message goes out after a completed one;
   * otherwise the queue waits. Returns whether one went out.
   */
  advance: (completed: boolean) => boolean
}

export function createMessageQueue(): MessageQueue {
  const state = createStore<MessageQueueState>(() => ({
    items: [],
    paused: false,
  }))
  let target: QueueTarget | null = null
  /** The next one goes out however the running answer ends. */
  let sendsNext = false

  const remove = (id: string) =>
    state.setState(({ items, paused }) => {
      const rest = items.filter((item) => item.id !== id)
      // A queue that has run empty is not paused any more.
      return { items: rest, paused: paused && rest.length > 0 }
    })
  const sendFirst = () => {
    const [first] = state.getState().items
    if (!first || !target) return false
    if (target.send(first.text, first.retrievalDepth) === false) {
      state.setState({ paused: true })
      return false
    }
    remove(first.id)
    return true
  }

  return {
    state,
    connect(next) {
      target = next
    },
    add(text, retrievalDepth) {
      state.setState(({ items }) => ({
        items: [...items, { id: uuidv4(), text, retrievalDepth }],
      }))
    },
    take(id) {
      const { items } = state.getState()
      remove(id)
      return items.find((item) => item.id === id)?.text
    },
    clear() {
      sendsNext = false
      state.setState({ items: [], paused: false })
    },
    resume() {
      state.setState({ paused: false })
      if (!target?.isRunning()) sendFirst()
    },
    sendNow(id) {
      const { items } = state.getState()
      const chosen = items.find((item) => item.id === id)
      if (!chosen || !target) return
      state.setState({
        items: [chosen, ...items.filter((item) => item !== chosen)],
      })
      if (!target.isRunning()) {
        sendFirst()
        return
      }
      sendsNext = true
      target.stop()
    },
    advance(completed) {
      const { items, paused } = state.getState()
      const asked = sendsNext
      sendsNext = false
      if (!items.length) return false
      if (asked || (completed && !paused)) return sendFirst()
      state.setState({ paused: true })
      return false
    },
  }
}

/** What waits in the queue, with the operations a page offers on it. */
export function useMessageQueue(queue: MessageQueue) {
  const waiting = useStore(queue.state)
  return useMemo(() => ({ ...queue, ...waiting }), [queue, waiting])
}

export type QueuedMessages = ReturnType<typeof useMessageQueue>
