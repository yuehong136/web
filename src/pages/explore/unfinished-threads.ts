import { withUnfinishedTurns } from '@/lib/chat/unfinished-turns'
import { sameRequestIdentity } from '@/lib/request-identity'
import { useAuthStore } from '@/stores/auth'
import type { ExploreMessage } from './hooks/use-explore-conversation'

/**
 * What the service does not have of the threads Explore showed. It keeps a
 * turn once its answer is complete, and nothing of a chat that never got an
 * id. The page holds only the thread on screen, so the rest waits here for the
 * reader's return: in memory only, and for one identity.
 */
const LIMIT = 20

/** By conversation: the threads that were left with an unfinished answer. */
const unfinished = new Map<string, readonly ExploreMessage[]>()

/** A chat without an id, and where it was left. */
interface UnsavedThread {
  /** The history entry: Back and Forward find it there. */
  entry: string
  /** The app it was with. No other one goes on with it. */
  app: string
  /** The reader went on to a new chat, so only its own entry leads back. */
  isOver?: boolean
  messages: ExploreMessage[]
}
let unsaved: UnsavedThread[] = []

/** Also for tests: ends the visit as a change of identity does. */
export function forgetThreads() {
  unfinished.clear()
  unsaved = []
}

useAuthStore.subscribe((next, previous) => {
  if (!sameRequestIdentity(next, previous)) forgetThreads()
})

export const isUnfinished = ({ runPhase }: ExploreMessage) =>
  runPhase !== undefined && runPhase !== 'completed'

/** Also an answer from the time when the conversation could not be created. */
const isOnlyHere = (message: ExploreMessage) =>
  isUnfinished(message) || (message.runPhase !== undefined && !message.turn)

/** The conversation is about to leave the screen, its answer settled. */
export function leaveConversation(id: string, messages: ExploreMessage[]) {
  unfinished.delete(id)
  if (messages.some(isOnlyHere)) unfinished.set(id, messages)
}

/** What the service has of a conversation, and what only this page had. */
export const withUnfinished = (id: string, saved: ExploreMessage[]) =>
  withUnfinishedTurns(saved, unfinished.get(id) ?? [], isOnlyHere)

export function leaveUnsaved(thread: UnsavedThread) {
  if (thread.messages.some(({ role }) => role === 'user'))
    unsaved = [...unsaved, thread].slice(-LIMIT)
}

const leftAt = (entry: string, app: string) =>
  unsaved.findLast((thread) => thread.entry === entry && thread.app === app)

export const hasUnsaved = (entry: string, app: string) =>
  leftAt(entry, app) !== undefined

/**
 * The chat with the app that was left at this entry, or else the last one,
 * unless the reader asks for a new one.
 */
export function takeUnsaved(entry: string, app: string, isNewChat = false) {
  const thread =
    leftAt(entry, app) ??
    (isNewChat
      ? undefined
      : unsaved.findLast((item) => item.app === app && !item.isOver))
  if (thread) unsaved = unsaved.filter((item) => item !== thread)
  return thread?.messages
}
