import type { QueryClient } from '@tanstack/react-query'
import { conversationAPI, toConversationSummary } from '@/api/conversation'
import { changeConversationLists, chatKeys } from '@/hooks/use-chat-request'
import { toast } from '@/lib/toast'
import i18n from '@/locales/i18n'
import type { ChatMessage } from '../types'
import { toChatMessages } from '../utils/chat-history'
import {
  currentHomeSession,
  isHomeOpen,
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
  session.state.setState({ isLoadingHistory: true })
  return session.generation
}

// 只有仍是当前一代时才结束加载状态，不会清掉接替它的请求
function settle(session: HomeSession, generation: number) {
  if (generation === session.generation)
    session.state.setState({ isLoadingHistory: false })
}

function show(session: HomeSession, id: string, messages: ChatMessage[]) {
  session.state.setState({ conversationId: id })
  session.transcript.setMessages(messages)
}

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
    if (generation === session.generation) show(session, id, messages)
  } catch {
    if (generation !== session.generation) return
    if (isHomeOpen()) toast.error(i18n.t('home.history.loadFailed'))
    // Nobody is there to read that: the next visit loads it again.
    else session.synced = null
  } finally {
    settle(session, generation)
  }
}

/**
 * Creates the server conversation for a first send and shows its opening
 * messages. Resolves null once a newer selection has replaced it.
 */
export async function createConversation(
  session: HomeSession,
  queryClient: QueryClient,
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
    show(session, created.id, opening)
    return { id: created.id, messages: opening }
  } finally {
    // 创建失败也要结束加载状态，界面不能停在"加载对话历史"
    settle(session, generation)
  }
}
