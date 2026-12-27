import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ROUTES } from '@/constants'
import { useHomeActivity } from '@/lib/chat-runs/home-activity'
import {
  pageOfAddress,
  readConversationAddress,
} from '@/lib/conversation-address'
import { useHomeStore } from '@/stores/home'

/**
 * What a visit to Home's plain address asks for, as `location.state`. Each is
 * answered once, when the reader first gets there.
 */
export interface HomeVisitRequest {
  /** A new conversation, whatever was open. */
  newChat?: boolean
  /** A conversation of this visit that was set aside. */
  thread?: string
  /** The question in the Home store that has this id. */
  question?: number
}

/**
 * The conversation open in Home and the app it belongs to, for the frame
 * around the pages. Before a conversation is open, the app chosen for the next
 * one; on other pages, what Home was left at.
 */
export function useHomeConversation() {
  const { pathname } = useLocation()
  const { place, app: known } = useHomeActivity()
  const chosen = useHomeStore((state) => state.selectedApps[0])
  const { appId, conversationId } = readConversationAddress(
    ROUTES.HOME,
    pageOfAddress(pathname) === ROUTES.HOME ? pathname : place,
  )
  return {
    appId: appId ?? chosen?.id ?? null,
    /** Missing until Home has read it. */
    app: appId ? [known, chosen].find((app) => app?.id === appId) : chosen,
    conversationId,
  }
}

/**
 * Leaves for a new conversation in Home, which keeps the app of the one that
 * is open there.
 */
export function useNewChat() {
  const navigate = useNavigate()
  return useCallback(
    (request: HomeVisitRequest = { newChat: true }) => {
      const { place, app } = useHomeActivity.getState()
      if (app && app.id === readConversationAddress(ROUTES.HOME, place).appId)
        useHomeStore.getState().selectApp(app)
      navigate(ROUTES.HOME, { state: request })
    },
    [navigate],
  )
}
