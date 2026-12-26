import { v4 as uuidv4 } from 'uuid'
import { splitQuote } from '@/lib/chat/quoted-question'
import { resolveAnswerKind, settleAnswerMessage } from '../utils/answer-status'
import {
  detachRequest,
  NEW_CONVERSATION_DRAFT,
  resetConversation,
  type HomeSession,
} from './home-session'

/**
 * Model and MCP conversations are not saved by the service. A new chat sets
 * the shown one aside (a running answer settles as stopped) so it can be
 * reopened during this visit.
 */
const LIMIT = 20

function setAside(session: HomeSession) {
  const { request, transcript, threadId: id } = session
  const kind = request ? resolveAnswerKind(request.verdict, 'stopped') : null
  const shown = transcript.getMessages()
  const messages =
    (kind && request?.restore) ||
    shown.map((message) =>
      message.id === request?.assistantMessageId
        ? settleAnswerMessage(message, kind)
        : message,
    )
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

/** Ends the running answer and shows an empty conversation with a new id. */
export function clearConversation(session: HomeSession) {
  detachRequest(session)
  resetConversation(session)
  dropQuote(session)
  session.threadId = uuidv4()
}

/** `keep`: false for app conversations, which live on the service. */
export function startNewThread(session: HomeSession, keep: boolean) {
  if (keep) setAside(session)
  clearConversation(session)
}

export function openThread(session: HomeSession, id: string) {
  const thread = session.state.getState().threads.find((item) => item.id === id)
  if (!thread) return
  session.state.setState(({ threads }) => ({
    threads: threads.filter((item) => item.id !== id),
  }))
  startNewThread(session, true)
  session.threadId = thread.id
  session.transcript.setMessages(thread.messages)
}

export function keepPosition(
  session: HomeSession,
  position: HomeSession['position'],
) {
  session.position = position
}

/** Whether "new chat" was asked for since this session last looked. */
export function answerNewChat(session: HomeSession, request: number): boolean {
  const asked = request > session.newChatRequest
  session.newChatRequest = request
  return asked
}
