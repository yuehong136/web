/**
 * 首页会话：当前对话、在途请求、搁置的对话、草稿和排队消息都属于"这次访问"，
 * 不属于挂载中的页面。离开首页只是不再订阅，回答继续生成，回来时原样接上。
 *
 * 会话只属于一个登录身份。身份一变，旧会话立即作废并被全新的会话替换，
 * 首页没有挂载时也一样，所以 A → B → A 不会带回之前的内容。
 * 内容只留在内存里：不写 localStorage，也不进 Query cache，刷新页面后不再继续。
 */
import { useLayoutEffect } from 'react'
import { v4 as uuidv4 } from 'uuid'
import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { Choice } from '@/components/skill-use/model'
import type { ChatScrollPosition } from '@/hooks/chat-scroll-position'
import type { ConversationFailure } from '@/lib/chat/conversation-failure'
import { createMessageQueue, type MessageQueue } from '@/lib/chat/message-queue'
import { reopenQuestion } from '@/lib/chat/quoted-question'
import {
  createTranscriptStore,
  type TranscriptStore,
} from '@/lib/chat/transcript-store'
import {
  rememberHomeApp,
  rememberHomePlace,
  useHomeActivity,
  type HomeActivity,
} from '@/lib/chat-runs/home-activity'
import { ROUTES } from '@/constants'
import { sameRequestIdentity } from '@/lib/request-identity'
import { createTabGuard } from '@/lib/tab-guard'
import { useAuthStore } from '@/stores/auth'
import type { ChatMessage } from '../types'
import type { AnswerVerdict } from '../utils/answer-status'
import type { ImageDraft } from '../utils/chat-images'

/** 一次发送对首页流式状态的所有权 */
export interface HomeRequest {
  readonly controller: AbortController
  /** 占位助手消息创建后记录，之后只更新这条消息 */
  assistantMessageId: string | null
  /** 流里已得出的结论（完成或业务失败），此后的帧、停止与断开都不改判 */
  verdict: AnswerVerdict
  /** 重新生成没有完成时恢复的原对话 */
  readonly restore?: ChatMessage[]
  /** The question, shown only once its new conversation has an id. */
  readonly question?: string
  /** 图片由页面上的弹窗观察结果，页面离开时随之结束 */
  readonly endsWithPage?: boolean
}

/** A model or MCP conversation set aside during this visit. */
export interface HomeLocalThread {
  id: string
  /** The first question, as the conversation header shows it. */
  title: string
  messages: ChatMessage[]
  /** When it was set aside, in milliseconds. */
  updatedAt: number
}

/** Draft key for a conversation that has no server id yet. */
export const NEW_CONVERSATION_DRAFT = 'new'

/** Unsent work of one conversation. */
export interface HomeDraft {
  text?: string
  /** The passage of an answer the question is about. */
  quote?: string
  methods?: Choice[]
  /** What its questions are limited to, while this app answers them. */
  documents?: { appId: string; docIds: readonly string[] }
}

/** A message that was not sent, or no longer is to be, back in the draft. */
export const reopenInDraft = (
  message: string,
  draft: HomeDraft = {},
): HomeDraft => ({ ...draft, ...reopenQuestion(message, draft) })

/** What is being written for a new conversation goes with it once it has an id. */
export const adoptDraft = (
  drafts: HomeSessionState['drafts'],
  id: string,
): HomeSessionState['drafts'] => {
  const draft = drafts[NEW_CONVERSATION_DRAFT]
  return draft?.text || draft?.quote || draft?.documents?.docIds.length
    ? { ...drafts, [NEW_CONVERSATION_DRAFT]: {}, [id]: draft }
    : drafts
}

export interface HomeSessionState {
  /**
   * Names the thread on screen: its place is remembered under it. A saved
   * conversation keeps the name it was created with here, or takes its id.
   */
  threadId: string
  conversationId: string | null
  isLoadingHistory: boolean
  historyFailure: ConversationFailure | null
  isStreaming: boolean
  /** 接纳闸门：从接纳一次发送到它结束，期间拒绝其他发送 */
  isSendPending: boolean
  imageDraft: ImageDraft | null
  threads: HomeLocalThread[]
  drafts: Record<string, HomeDraft>
}

export interface HomeSession {
  /** 'user:tenant'; null until Home first shows this session. */
  identity: string | null
  readonly transcript: TranscriptStore<ChatMessage>
  readonly state: StoreApi<HomeSessionState>
  /** Messages waiting for the running answer; sent as Home was last set up. */
  readonly queue: MessageQueue
  /** 当前持有流式状态的请求；为 null 时没有任何请求可以写入 */
  request: HomeRequest | null
  /** 会话所属范围（身份 + 应用）与已同步的选中会话 */
  synced: { scope: string; target: string | null } | null
  /**
   * The history entry Home shows, and the threads earlier ones ended on. A
   * saved conversation is not among them: it has an address of its own.
   */
  entry: string | null
  readonly entries: Map<string, string | null>
  /** Thread ids of the conversations created during this visit. */
  readonly created: Map<string, string>
  /** 每次载入或创建对话加一；只有最新一代的响应可以落地 */
  generation: number
  /**
   * An edited question replaced a turn the service still holds. The next
   * question of this app conversation sends the shown history along.
   */
  branched: boolean
  /**
   * App conversations that were left with an unfinished answer, by id. The
   * service does not keep such a turn, so it is added when they are loaded.
   */
  readonly unfinished: Map<string, readonly ChatMessage[]>
  /** Where the reader left each thread. */
  readonly positions: Map<string, ChatScrollPosition>
}

const emptyState: Omit<HomeSessionState, 'threadId'> = {
  conversationId: null,
  isLoadingHistory: false,
  historyFailure: null,
  isStreaming: false,
  isSendPending: false,
  imageDraft: null,
  threads: [],
  drafts: {},
}

function createHomeSession(
  identity: string | null,
  drafts: HomeSessionState['drafts'] = {},
): HomeSession {
  const session: HomeSession = {
    identity,
    transcript: createTranscriptStore<ChatMessage>(),
    state: createStore<HomeSessionState>(() => ({
      ...emptyState,
      threadId: uuidv4(),
      drafts,
    })),
    queue: createMessageQueue(),
    request: null,
    synced: null,
    entry: null,
    entries: new Map(),
    created: new Map(),
    generation: 0,
    branched: false,
    unfinished: new Map(),
    positions: new Map(),
  }
  session.state.subscribe(guardTab)
  session.transcript.shown.subscribe(guardTab)
  return session
}

const visit = createStore<{ session: HomeSession }>(() => ({
  session: createHomeSession(null),
}))

export const currentHomeSession = () => visit.getState().session

/** 收回当前请求的归属：只终止本地订阅，保留已生成内容，不代表服务端已取消 */
export function detachRequest(session: HomeSession) {
  const { request } = session
  if (!request) return
  session.request = null
  request.controller.abort()
  session.state.setState({ isStreaming: false })
  const { assistantMessageId } = request
  if (assistantMessageId)
    session.transcript.setMessages((prev) =>
      prev.map((message) =>
        message.id === assistantMessageId && message.isStreaming
          ? { ...message, isStreaming: false }
          : message,
      ),
    )
}

/** Drops pending history and the queue, and shows an empty conversation. */
export function resetConversation(
  session: HomeSession,
  threadId: string = uuidv4(),
) {
  session.generation += 1
  session.branched = false
  session.state.setState({
    threadId,
    conversationId: null,
    isLoadingHistory: false,
    historyFailure: null,
    imageDraft: null,
  })
  session.queue.clear()
  session.transcript.setMessages([])
}

/** 作废当前会话并换上全新的一份；旧会话里晚到的帧写不进任何可见的地方。 */
function replaceSession(
  identity: string | null,
  drafts?: HomeSessionState['drafts'],
) {
  const old = currentHomeSession()
  detachRequest(old)
  resetConversation(old)
  old.state.setState({ threads: [], drafts: {} })
  old.unfinished.clear()
  old.transcript.dispose()
  visit.setState({ session: createHomeSession(identity, drafts) })
  showHomeActivity(null)
  // Drafts are kept for the same person, who also finds the conversation again.
  if (!drafts) {
    rememberHomePlace(ROUTES.HOME)
    rememberHomeApp()
  }
  guardTab()
}

// 同步作废：在 auth 状态切换返回之前、任何旧帧落地之前完成
useAuthStore.subscribe((next, previous) => {
  if (sameRequestIdentity(next, previous)) return
  const samePerson =
    next.user?.id === previous.user?.id &&
    next.user?.tenant_id === previous.user?.tenant_id
  // 同一个人换了令牌：对话重新载入，还没发出的草稿仍是他自己的
  replaceSession(
    null,
    samePerson ? currentHomeSession().state.getState().drafts : undefined,
  )
})

/** For tests: ends the session as a change of identity does. */
export const resetHomeSession = () => replaceSession(null)

// ---------------------------------------------------------------------------
// The tab asks before it closes, only while closing would lose something: an
// answer being written, or a conversation the service does not keep.

const askBeforeClosing = createTabGuard()

function guardTab() {
  const { state, transcript } = currentHomeSession()
  const { isStreaming, conversationId, threads } = state.getState()
  askBeforeClosing(
    isStreaming ||
      threads.length > 0 ||
      (!conversationId && transcript.shown.getState().ids.length > 0),
  )
}

// ---------------------------------------------------------------------------
// Home on screen: an answer that ends there needs no mark in the navigation,
// and only there may a toast speak about it.

let openPages = 0

export const isHomeOpen = () => openPages > 0

export function showHomeActivity(activity: HomeActivity | null) {
  if (useHomeActivity.getState().activity !== activity)
    useHomeActivity.setState({ activity })
}

/** Home is on screen until the returned function runs. */
export function enterHome() {
  openPages += 1
  // What ended while Home was away is seen now.
  if (useHomeActivity.getState().activity !== 'running') showHomeActivity(null)
  return () => {
    openPages -= 1
    const session = currentHomeSession()
    if (session.request?.endsWithPage) detachRequest(session)
    session.state.setState({ imageDraft: null })
  }
}

/** The session of this identity. It outlives the page that shows it. */
export function useHomeSession(identity: string): HomeSession {
  const session = useStore(visit, (state) => state.session)
  useLayoutEffect(() => {
    const current = currentHomeSession()
    if (current.identity === null) current.identity = identity
    else if (current.identity !== identity) replaceSession(identity)
  }, [session, identity])
  return session
}
