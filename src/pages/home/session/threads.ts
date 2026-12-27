import { splitQuote } from '@/lib/chat/quoted-question'
import type { ChatMessage } from '../types'
import { resolveAnswerKind, settleAnswerMessage } from '../utils/answer-status'
import {
  detachRequest,
  NEW_CONVERSATION_DRAFT,
  reopenInDraft,
  resetConversation,
  type HomeSession,
} from './home-session'

/** How many conversations stay reopenable in one visit. */
const LIMIT = 20

/** The thread as it is left: a running answer settles as stopped. */
function leftThread({ request, transcript }: HomeSession): ChatMessage[] {
  const kind = request ? resolveAnswerKind(request.verdict, 'stopped') : null
  return (
    (kind && request?.restore) ||
    transcript
      .getMessages()
      .map((message) =>
        message.id === request?.assistantMessageId
          ? settleAnswerMessage(message, kind)
          : message,
      )
  )
}

/**
 * Model and MCP conversations are not saved by the service. A new chat sets
 * the shown one aside so it can be reopened during this visit.
 */
function setAside(session: HomeSession) {
  const { threadId: id } = session.state.getState()
  const messages = leftThread(session)
  const title = splitQuote(
    messages.find((message) => message.role === 'user')?.content ?? '',
  ).question.trim()
  if (!title) return
  session.state.setState(({ threads }) => ({
    threads: [
      { id, title, messages, updatedAt: Date.now() },
      ...threads.filter((thread) => thread.id !== id),
    ].slice(0, LIMIT),
  }))
}

/** App conversations are saved, except for the turns without a full answer. */
function keepUnfinished(session: HomeSession, conversationId: string) {
  const messages = leftThread(session)
  if (messages.some(({ status }) => status))
    session.unfinished.set(conversationId, messages)
  else session.unfinished.delete(conversationId)
}

/** 会话没有建成，问题还没有地方显示：放回输入框，之后写下的内容接在后面 */
export const returnQuestion = (session: HomeSession, text: string) =>
  session.state.setState(({ drafts }) => ({
    drafts: {
      ...drafts,
      [NEW_CONVERSATION_DRAFT]: reopenInDraft(
        text,
        drafts[NEW_CONVERSATION_DRAFT],
      ),
    },
  }))

/** The next conversation starts from the unsent text, not from a passage of this one. */
function dropQuote({ state }: HomeSession) {
  const { drafts } = state.getState()
  const draft = drafts[NEW_CONVERSATION_DRAFT]
  if (draft?.quote)
    state.setState({
      drafts: {
        ...drafts,
        [NEW_CONVERSATION_DRAFT]: { ...draft, quote: undefined },
      },
    })
}

/** Ends the running answer and shows an empty conversation, by default a new one. */
export function clearConversation(session: HomeSession, threadId?: string) {
  detachRequest(session)
  resetConversation(session, threadId)
  dropQuote(session)
}

/** Shows another thread, and keeps what the service does not have of this one. */
export function startNewThread(session: HomeSession, threadId?: string) {
  const { request } = session
  const { conversationId } = session.state.getState()
  if (conversationId) keepUnfinished(session, conversationId)
  else setAside(session)
  if (request?.question && !request.assistantMessageId)
    returnQuestion(session, request.question)
  clearConversation(session, threadId)
}

export const findThread = ({ state }: HomeSession, id: string) =>
  state.getState().threads.find((thread) => thread.id === id)

/** Shows a thread of this visit again. One that was left empty is empty still. */
export function openThread(session: HomeSession, id: string) {
  if (id === session.state.getState().threadId) return
  const thread = findThread(session, id)
  session.state.setState(({ threads }) => ({
    threads: threads.filter((item) => item.id !== id),
  }))
  startNewThread(session, id)
  if (thread) session.transcript.setMessages(thread.messages)
}

/**
 * Follows the browser's history. Conversations without an id share one
 * address, so each entry remembers the thread it ended on. Returns that thread
 * when the reader comes back to the entry.
 */
export function enterEntry(session: HomeSession, entry: string) {
  const { entries, state } = session
  if (session.entry === entry) return undefined
  const { conversationId, threadId } = state.getState()
  if (session.entry)
    entries.set(session.entry, conversationId ? null : threadId)
  session.entry = entry
  return entries.get(entry)
}
