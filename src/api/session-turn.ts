import { API_BASE_URL } from '@/constants'
import { apiClient, APIError } from './client'
import type { ConversationSession } from './conversation'
import { storedTurns } from '@/lib/chat/session-turn'

export type TurnChange = { thumbup: boolean; feedback?: string } | null

/** A confirmed deletion removes both messages. A rating returns the saved assistant state. */
export async function changeSessionTurn(
  chatId: string,
  sessionId: string,
  turnId: string,
  change: TurnChange,
) {
  const unconfirmed = () =>
    new APIError(502, 'UNCONFIRMED_TURN', 'Unconfirmed message change.')
  if (
    [chatId, sessionId, turnId].some((id) => !id.trim() || /^\.{1,2}$/.test(id))
  )
    throw unconfirmed()
  const path = `/chats/${encodeURIComponent(chatId)}/sessions/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(turnId)}`
  const config = {
    baseURL: `${API_BASE_URL}/api`,
    responseContract: 'rest200' as const,
  }
  const result = change
    ? await apiClient.put<ConversationSession>(
        `${path}/feedback`,
        change,
        config,
      )
    : await apiClient.delete<ConversationSession>(path, config)
  if (
    result?.id !== sessionId ||
    result.chat_id !== chatId ||
    !Array.isArray(result.messages) ||
    result.messages.some(
      (message) => !message || typeof message.role !== 'string',
    )
  )
    throw unconfirmed()
  if (!change) {
    if (result.messages.some((m) => m.id === turnId)) throw unconfirmed()
    return null
  }
  const turn = storedTurns(result.messages).find((item) => item?.id === turnId)
  if (
    !turn ||
    turn.thumbup !== change.thumbup ||
    (change.feedback && turn.feedback !== change.feedback)
  )
    throw unconfirmed()
  return turn
}
