import type { QueryClient } from '@tanstack/react-query'
import { conversationAPI, toConversationSummary } from '@/api/conversation'
import { changeConversationLists, chatKeys } from '@/hooks/use-chat-request'
import { conversationFailure } from '@/lib/chat/conversation-failure'
import { withUnfinishedTurns } from '@/lib/chat/unfinished-turns'
import i18n from '@/locales/i18n'
import type { ChatMessage } from '../types'
import { toChatMessages } from '../utils/chat-history'
import {
  adoptDraft,
  currentHomeSession,
  isHomeOpen,
  resetConversation,
  type HomeSession,
} from './home-session'

/**
 * Every history load or conversation creation starts a new generation, and a
 * response lands only while its generation is current. The last selection
 * therefore wins, and a superseded request can neither show its messages nor
 * clear the loading state of the request that replaced it.
 */
function begin(session: HomeSession) {
  session.generation += 1
  session.state.setState({ isLoadingHistory: true, historyFailure: null })
  return session.generation
}

// 只有仍是当前一代时才结束加载状态，不会清掉接替它的请求
function settle(session: HomeSession, generation: number) {
  if (generation === session.generation)
    session.state.setState({ isLoadingHistory: false })
}

/** What the service has of a conversation, and what only this visit has. */
const merge = (saved: ChatMessage[], shown: readonly ChatMessage[] = []) =>
  withUnfinishedTurns(saved, shown, ({ status }) => status !== undefined)

/** Loads and shows a conversation unless a newer selection replaced it. */
export async function loadConversation(
  session: HomeSession,
  queryClient: QueryClient,
  dialogId: string,
  id: string,
) {
  const generation = begin(session)
  try {
    const detail = await conversationAPI.getConversationDetail(dialogId, id)
    // The lists show this conversation even when its page is not loaded. The
    // cache belongs to whoever is signed in now.
    if (session === currentHomeSession())
      queryClient.setQueryData(
        chatKeys.conversationSummary(id),
        toConversationSummary({ ...detail, id }),
      )
    if (generation !== session.generation) return
    const messages = await toChatMessages(detail)
    if (generation !== session.generation) return
    session.state.setState({ conversationId: id })
    session.transcript.setMessages(merge(messages, session.unfinished.get(id)))
  } catch (error) {
    if (generation !== session.generation) return
    if (isHomeOpen())
      session.state.setState({ historyFailure: conversationFailure(error) })
    // Nobody is there to read that: the next visit loads it again.
    else session.synced = null
  } finally {
    settle(session, generation)
  }
}

const countUnfinished = (messages: ChatMessage[]) =>
  messages.filter(({ status }) => status).length

/** The questions of a thread, and which of them still wait for an answer. */
const outline = (messages: ChatMessage[]) =>
  messages
    .flatMap(({ role, id, status }) =>
      role === 'user' ? [id] : status ? ['!'] : [],
    )
    .join()

/**
 * Reads the conversation on screen once more when the reader comes back to it:
 * it may have gone on in Explore or in another tab. Asking again sends the
 * shown turns as all there are, and the service would forget the others.
 * Questions without a complete answer stay: only this page has them. Nothing
 * blinks, and what the reader does in the meantime comes first.
 */
export async function refreshConversation(
  session: HomeSession,
  dialogId: string,
  id: string,
) {
  const { generation, transcript } = session
  const shown = transcript.getMessages()
  const isUntouched = () =>
    generation === session.generation && transcript.getMessages() === shown
  try {
    const messages = merge(
      await toChatMessages(
        await conversationAPI.getConversationDetail(dialogId, id),
      ),
      shown,
    )
    if (!isUntouched() || outline(messages) === outline(shown)) return
    // An edited question stays in place of the turn it replaces, which the
    // service gives up only when it stores the answer.
    if (
      session.branched &&
      countUnfinished(messages) === countUnfinished(shown)
    )
      return
    session.branched = false
    transcript.setMessages(messages)
  } catch (error) {
    // One that could not be read this time stays as it is.
    if (!isUntouched() || conversationFailure(error) !== 'missing') return
    resetConversation(session)
    session.state.setState({ historyFailure: 'missing' })
  }
}

/**
 * Creates the server conversation for a first send and shows its opening
 * messages. The thread on screen becomes this conversation: it counts as the
 * one that is open from the moment it has an id, and what is being written
 * goes with it. Resolves null once a newer selection has replaced it.
 */
export async function createConversation(
  session: HomeSession,
  queryClient: QueryClient,
  scope: string,
  dialogId: string,
  name: string,
): Promise<{ id: string; messages: ChatMessage[] } | null> {
  const generation = begin(session)
  try {
    const created = await conversationAPI.createConversation(dialogId, name)
    if (created?.id && session === currentHomeSession()) {
      // 服务端已有这条会话：侧栏列表立即出现并刷新，让标题和选中项对得上
      changeConversationLists(queryClient, dialogId, {
        type: 'created',
        session: created,
      })
    }
    if (generation !== session.generation) return null
    if (!created?.id) throw new Error(i18n.t('home.history.createFailed'))

    // 创建结果已带应用开场白，无需再读一次会话详情
    const opening = await toChatMessages(created)
    if (generation !== session.generation) return null
    const { id } = created
    session.synced = { scope, target: id }
    session.created.set(id, session.state.getState().threadId)
    session.state.setState(({ drafts }) => ({
      conversationId: id,
      drafts: adoptDraft(drafts, id),
    }))
    session.transcript.setMessages(opening)
    return { id, messages: opening }
  } finally {
    // 创建失败也要结束加载状态，界面不能停在"加载对话历史"
    settle(session, generation)
  }
}
