import { useCallback, useEffect, useEffectEvent, useRef } from 'react'
import { useLocation, useNavigate, type NavigateOptions } from 'react-router'
import { ROUTES } from '@/constants'
import { useIsLeaving } from '@/hooks/use-is-leaving'
import {
  conversationPath,
  useConversationAddress,
} from '@/lib/conversation-address'
import { hasUnsaved, leaveUnsaved, takeUnsaved } from '../unfinished-threads'
import type { ExploreConversation } from './use-explore-conversation'

/** The apps to add, instead of a conversation with one. */
export const EXPLORE_MARKET = `${ROUTES.EXPLORE}?view=market`

/** What a link to an app asks for, as `location.state`: a conversation from its start. */
export interface ExploreVisitRequest {
  newChat?: boolean
}
export const NEW_CHAT: ExploreVisitRequest = { newChat: true }

/**
 * Shows the conversation the address names: after a reload, a link, Back and
 * Forward. One that is created here gets its address, in the same history
 * entry, while its answer goes on.
 */
export function useExploreAddress({
  conversation,
  selectedApp,
  pending = false,
  onLeave,
}: {
  conversation: ExploreConversation
  selectedApp: string
  /** Which app is selected is not known yet. */
  pending?: boolean
  /** Another conversation is about to be shown. */
  onLeave: (keepUnassignedFiles: boolean) => void
}) {
  const navigate = useNavigate()
  const { key: entry, search, state } = useLocation()
  const { appId, conversationId: target } = useConversationAddress(
    ROUTES.EXPLORE,
  )
  const isLeaving = useIsLeaving()
  const {
    transcript,
    abortChat,
    activeConversationKey: shown = null,
    fetchConversationDetail,
    resetConversation,
  } = conversation
  const last = useRef<{ entry: string; scope: string; app: string } | null>(
    null,
  )
  const scope = appId ?? search
  const isNewChat = Boolean((state as ExploreVisitRequest | null)?.newChat)

  /** A chat that has no address yet is found again where it was left. */
  const leaveChat = useEffectEvent((before = last.current, isOver = false) => {
    if (!before || shown) return
    abortChat()
    leaveUnsaved({
      entry: before.entry,
      app: before.app,
      isOver,
      messages: transcript.getMessages(),
    })
  })
  useEffect(() => () => leaveChat(), [])

  useEffect(() => {
    const before = last.current
    last.current = { entry, scope, app: selectedApp }
    const isSameEntry = before?.entry === entry
    if (isSameEntry && shown && !target) {
      if (!isLeaving)
        navigate(conversationPath(ROUTES.EXPLORE, selectedApp, shown), {
          replace: true,
        })
      return
    }
    const isShown =
      shown === target &&
      (Boolean(target) ||
        isSameEntry ||
        (!isNewChat &&
          !hasUnsaved(entry, selectedApp) &&
          (!before || before.scope === scope)))
    if (!isShown) {
      leaveChat(before, isNewChat)
      // Only the first app chosen for a draft can adopt unassigned files.
      // A file from an app never follows the reader to another one.
      onLeave(!!before && !before.app && !shown && !target && !!selectedApp)
      if (appId && target) void fetchConversationDetail(appId, target)
      else resetConversation()
    }
    if (target || pending || transcript.getMessages().length) return
    const left = takeUnsaved(entry, selectedApp, isNewChat)
    if (left) transcript.setMessages(left)
  }, [
    entry,
    scope,
    appId,
    target,
    shown,
    isNewChat,
    isLeaving,
    selectedApp,
    pending,
    navigate,
    onLeave,
    transcript,
    fetchConversationDetail,
    resetConversation,
  ])

  /** Opens a conversation of the app, or a new chat without one. */
  const openConversation = useCallback(
    (id?: string, options?: NavigateOptions) => {
      void navigate(conversationPath(ROUTES.EXPLORE, selectedApp, id), options)
    },
    [navigate, selectedApp],
  )
  return openConversation
}
