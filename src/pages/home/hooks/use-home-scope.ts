import { useEffect } from 'react'
import type { HomeVisitRequest } from '@/hooks/use-home-conversation'
import { useHomeStore } from '@/stores/home'
import {
  enterEntry,
  findThread,
  openThread,
  startNewThread,
} from '../session/threads'
import type { HomeSession } from '../session/home-session'

/** The visit that brought the reader here, from `useLocation`. */
export interface HomeVisit {
  /** The history entry: Back and Forward come to the same one again. */
  key: string
  state?: HomeVisitRequest | null
}

const scopeOf = (identity: string, appId?: string | null) =>
  `${identity}|${appId ?? ''}`

/**
 * The conversation this visit opened without an address of its own and that
 * has been given an id meanwhile. The page moves to its address, and until
 * then it is the one that is open.
 */
export const createdConversation = (
  { entry, synced }: HomeSession,
  visit: HomeVisit,
  identity: string,
  appId: string | null,
) =>
  appId && entry === visit.key && synced?.scope === scopeOf(identity, appId)
    ? synced.target
    : null

interface HomeScope {
  session: HomeSession
  identity: string
  appId?: string | null
  selectedConversationId?: string | null
  visit: HomeVisit
  onNewChat?: () => void
  loadHistory: (id: string) => Promise<void>
}

/** Shows what the visit is about, unless the session already does. */
function syncWithVisit({
  session,
  identity,
  appId,
  selectedConversationId,
  visit: { key: entry, state: request },
  onNewChat,
  loadHistory,
}: HomeScope) {
  const { synced, entries } = session
  const scope = scopeOf(identity, appId)
  const target = selectedConversationId ?? null
  const isFirstVisit = session.entry !== entry && !entries.has(entry)
  const asked = isFirstVisit ? request : null
  const left = enterEntry(session, entry)
  const isOther = synced?.scope !== scope || synced.target !== target
  // Turn-specific choices belong to the current conversation.
  if (isOther || asked?.newChat) {
    useHomeStore.setState({
      thinkingMode: undefined,
      retrievalDepth: undefined,
    })
  }
  if (isOther) {
    session.synced = { scope, target }
    startNewThread(
      session,
      target ? (session.created.get(target) ?? target) : undefined,
    )
    if (target) void loadHistory(target)
  } else if (asked?.newChat) startNewThread(session)
  if (asked?.newChat) onNewChat?.()

  const thread = left ?? asked?.thread
  if (target || !thread) return
  if (appId && findThread(session, thread)) {
    // It was held with the model. The app was chosen after that.
    session.synced = { scope: scopeOf(identity), target }
    useHomeStore.getState().removeApp()
  }
  openThread(session, thread)
}

/**
 * Keeps the session on what the address says is open. Another app, another
 * conversation or another identity ends what was shown; leaving Home does
 * not, and returning to Home finds it.
 */
export function useHomeScope({
  session,
  identity,
  appId,
  selectedConversationId,
  visit,
  onNewChat,
  loadHistory,
}: HomeScope) {
  useEffect(() => {
    // The session of another identity is about to be replaced.
    if (session.identity !== identity) return
    syncWithVisit({
      session,
      identity,
      appId,
      selectedConversationId,
      visit,
      onNewChat,
      loadHistory,
    })
  }, [
    session,
    identity,
    appId,
    selectedConversationId,
    visit,
    onNewChat,
    loadHistory,
  ])
  return scopeOf(identity, appId)
}
