import { CloudOff, MessageSquareOff, RotateCw, SquarePen } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { PageEmptyState } from '@/components/patterns/page-states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { ConversationFailure } from '@/lib/chat/conversation-failure'
import { cn } from '@/lib/utils'
import './conversation-states.css'

/**
 * A saved conversation on its way: a question and its answer, in outline, in
 * the column the messages will take.
 */
export function ConversationSkeleton({
  fullWidth = false,
}: {
  fullWidth?: boolean
}) {
  const { t } = useTranslation()
  return (
    <div
      role="status"
      aria-busy
      data-conversation-loading
      className="min-h-0 flex-1 overflow-hidden px-space-md sm:px-space-lg"
    >
      <div
        className={cn(
          'conversation-skeleton mx-auto w-full',
          !fullWidth && 'max-w-2xl',
        )}
      >
        <Skeleton />
        <Skeleton lines={4} />
      </div>
      <span className="sr-only">{t('chat.conversation.loading')}</span>
    </div>
  )
}

/** In place of a title that is still being read. */
export function ConversationTitleSkeleton() {
  const { t } = useTranslation()
  return (
    <>
      <Skeleton className="inline-block w-32 align-middle" />
      <span className="sr-only">{t('chat.conversation.loading')}</span>
    </>
  )
}

/**
 * Stands in for a conversation that cannot be shown. One that is gone, or
 * not for this account, leaves a new one to start; one that could not be read
 * can be asked for again.
 */
export function ConversationUnavailable({
  failure,
  titleAs = 'h1',
  onRetry,
  onNewChat,
}: {
  failure: ConversationFailure
  titleAs?: 'h1' | 'h2'
  onRetry: () => void
  onNewChat: () => void
}) {
  const { t } = useTranslation()
  const isMissing = failure === 'missing'
  const Icon = isMissing ? MessageSquareOff : CloudOff
  return (
    <PageEmptyState
      role="alert"
      data-conversation-unavailable={failure}
      titleAs={titleAs}
      icon={<Icon className="size-icon-lg" aria-hidden="true" />}
      title={t(`chat.conversation.${failure}Title`)}
      description={t(`chat.conversation.${failure}Description`)}
      action={
        <>
          {!isMissing && (
            <Button onClick={onRetry}>
              <RotateCw aria-hidden="true" />
              {t('common.retry')}
            </Button>
          )}
          <Button
            variant={isMissing ? 'default' : 'outline'}
            onClick={onNewChat}
          >
            <SquarePen aria-hidden="true" />
            {t('chat.thread.newChat')}
          </Button>
        </>
      }
    />
  )
}

/**
 * The service saves a question together with its finished answer. Until then
 * a conversation read back has only the app's opening message, or nothing.
 */
export function NothingSavedYet({ onRefresh }: { onRefresh: () => void }) {
  const { t } = useTranslation()
  return (
    <div
      role="note"
      data-conversation-unsaved
      className="flex flex-col items-start gap-space-sm py-space-md text-sm text-fg-muted"
    >
      <p className="max-w-prose text-pretty">
        {t('chat.conversation.nothingSaved')}
      </p>
      <Button variant="outline" size="sm" onClick={onRefresh}>
        <RotateCw aria-hidden="true" />
        {t('common.refresh')}
      </Button>
    </div>
  )
}
