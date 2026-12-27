import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ChatThreadHeader } from '@/components/chat/chat-thread-header'
import { ConversationTitleSkeleton } from '@/components/patterns/chat/conversation-states'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import type { DialogApp } from '@/types/api'
import type { ExploreMode } from './explore-sidebar'

/** The open conversation and the app that answers in it, or the app alone. */
export function ExploreHeader({
  mode,
  app,
  title,
  isOpening,
  actions,
}: {
  mode: ExploreMode
  app?: DialogApp
  /** The name of the open conversation. */
  title?: string
  /** A conversation is on its way: a missing title is only not known yet. */
  isOpening: boolean
  actions?: ReactNode
}) {
  const { t } = useTranslation()
  if (mode === 'market')
    return <ChatThreadHeader title={t('explore.header.market')} />
  return (
    <ChatThreadHeader
      title={
        !title && isOpening ? (
          <ConversationTitleSkeleton />
        ) : (
          title || app?.name || t('explore.assistantFallback')
        )
      }
      identity={
        app && title ? (
          <>
            <EntityAvatar
              name={app.name}
              src={app.icon}
              seed={app.id}
              size="2xs"
            />
            <span className="truncate">{app.name}</span>
          </>
        ) : undefined
      }
      actions={actions}
    />
  )
}
