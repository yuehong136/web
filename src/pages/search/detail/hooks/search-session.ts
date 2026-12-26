/**
 * What a reader has in one search app: the rounds, the run that is writing the
 * last of them, the choices made in each and the unsent question. It belongs
 * to the visit, not to the mounted page: leaving only stops watching, the
 * answer goes on being written, and coming back finds everything in place.
 *
 * All sessions belong to one signed-in person and end with that identity, also
 * while no search page is mounted, so A, B, A brings nothing back. They stay in
 * memory: nothing goes to localStorage or the Query cache, and the tab asks
 * before a reload would lose them.
 */
import { useLayoutEffect } from 'react'
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { knowledgeAPI } from '@/api/knowledge'
import type { ChatScrollPosition } from '@/hooks/chat-scroll-position'
import { createChatDraft, type ChatDraft } from '@/lib/chat/draft-store'
import { createTabGuard } from '@/lib/tab-guard'
import { useAuthStore } from '@/stores/auth'
import {
  SearchExecutionPhase,
  type DocAgg,
  type SearchApp,
} from '@/types/search'
import {
  createSearchTranscript,
  type SearchTranscript,
} from './search-transcript'

/** Sessions kept after they were left, the ones opened last first. */
const MAX_SESSIONS = 8
/** Rounds kept in all of them; one round can hold a hundred passages. */
const MAX_ROUNDS = 80

export type RetrievalRequest = Parameters<
  typeof knowledgeAPI.retrievalTest.test
>[0]

/** What a round last asked the retrieval for, and the refinement under way. */
export interface SubmittedRetrieval {
  request: RetrievalRequest
  controller?: AbortController
}

export interface SearchSessionState {
  phase: SearchExecutionPhase
  /** Passages to return for the next round: the reader's last choice. */
  resultSize: number
  // By round.
  sizes: Readonly<Record<string, number>>
  pending: Readonly<Record<string, boolean>>
  errors: Readonly<Record<string, boolean>>
  /** The documents a round can be narrowed to. */
  sources: Readonly<Record<string, DocAgg[]>>
  /** The documents it is narrowed to; null or no entry means all of them. */
  filters: Readonly<Record<string, string[] | null>>
  /** What the reader opened or closed; otherwise only the latest is open. */
  expanded: Readonly<Record<string, boolean>>
}

export interface SearchSession {
  readonly key: string
  readonly appId: string | undefined
  readonly transcript: SearchTranscript
  readonly draft: ChatDraft
  readonly state: StoreApi<SearchSessionState>
  readonly retrievals: Map<string, SubmittedRetrieval>
  /** The tab each round was left on. */
  readonly views: Map<string, string>
  /** The run that may write to the rounds; null when none may. */
  run: AbortController | null
  /** The round in view when the page was left. */
  position?: ChatScrollPosition['row']
}

const EMPTY: SearchSessionState = {
  phase: SearchExecutionPhase.IDLE,
  resultSize: 10,
  sizes: {},
  pending: {},
  errors: {},
  sources: {},
  filters: {},
  expanded: {},
}

/** By key, in the order they were last opened. */
const sessions = new Map<string, SearchSession>()

function sessionFor(key: string, appId: string | undefined): SearchSession {
  let session = sessions.get(key)
  if (!session) {
    session = {
      key,
      appId,
      transcript: createSearchTranscript(),
      draft: createChatDraft(),
      state: createStore<SearchSessionState>(() => EMPTY),
      retrievals: new Map(),
      views: new Map(),
      run: null,
    }
    session.transcript.shown.subscribe(guardTab)
    sessions.set(key, session)
  }
  return session
}

/** Takes the rounds away from the current run; what it wrote stays. */
export function stopRun(session: SearchSession) {
  session.run?.abort()
  session.run = null
}

/** From now on only the returned run may write to the rounds. */
export function startRun(session: SearchSession): AbortController {
  stopRun(session)
  return (session.run = new AbortController())
}

/** Empties a session. The unsent question stays. */
export function clearSession(session: SearchSession) {
  stopRun(session)
  for (const { controller } of session.retrievals.values()) controller?.abort()
  session.retrievals.clear()
  session.views.clear()
  session.position = undefined
  session.state.setState(EMPTY, true)
  session.transcript.setMessages([])
}

/** Ends a session for good: a late answer finds nothing to write to. */
function endSession(session: SearchSession) {
  if (sessions.get(session.key) === session) sessions.delete(session.key)
  clearSession(session)
  session.draft.setState('', true)
}

/** Ends what is kept for an app the reader can no longer open. */
export function forgetSearchApp(appId: string) {
  for (const session of [...sessions.values()])
    if (session.appId === appId) endSession(session)
}

export function resetSearchSessions() {
  for (const session of [...sessions.values()]) endSession(session)
}

// Before the change of identity returns, and before any late answer lands.
useAuthStore.subscribe(({ user: next }, { user: previous }) => {
  if (next?.id !== previous?.id || next?.tenant_id !== previous?.tenant_id)
    resetSearchSessions()
})

/** `left` stays whatever its size, and so does any that is still being answered. */
function makeRoom(left: SearchSession) {
  let rounds = 0
  for (const [age, session] of [...sessions.values()].reverse().entries()) {
    const turns = session.transcript.getMessages()
    rounds += turns.length
    if (
      session !== left &&
      (age >= MAX_SESSIONS || rounds > MAX_ROUNDS) &&
      !turns.some((turn) => turn.isStreaming)
    )
      endSession(session)
  }
}

/** Puts a session on screen; the result takes it off again. */
function openSession(session: SearchSession) {
  sessions.delete(session.key)
  sessions.set(session.key, session)
  return () => {
    const empty =
      !session.transcript.getMessages().length &&
      !session.draft.getState().trim()
    if (empty && sessions.get(session.key) === session)
      sessions.delete(session.key)
    makeRoom(session)
  }
}

/** The signed-in reader's session in this app. It outlives the page. */
export function useSearchSession(app: SearchApp | null): SearchSession {
  const userId = useAuthStore((state) => state.user?.id)
  const tenantId = useAuthStore((state) => state.user?.tenant_id)
  const session = sessionFor(
    JSON.stringify([userId, tenantId, app?.tenant_id, app?.id]),
    app?.id,
  )
  useLayoutEffect(() => openSession(session), [session])
  return session
}

// ---------------------------------------------------------------------------
// No service keeps these rounds, so the tab asks before it closes over them,
// whichever page is open.

const askBeforeClosing = createTabGuard()

function guardTab() {
  askBeforeClosing(
    [...sessions.values()].some(
      ({ transcript }) => transcript.shown.getState().ids.length > 0,
    ),
  )
}
