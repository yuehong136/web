import { useTranslation } from 'react-i18next'
import { Check, MessageSquare, Plus } from 'lucide-react'
import { ScrollLoadMore } from '@/components/patterns/scroll-load-more'
import {
  mergeConversations,
  useFetchConversationsByDialog,
} from '@/hooks/use-chat-request'
import { useConversationTitles } from '@/hooks/use-conversation-titles'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import type { DialogApp } from '@/types/api'
import { useRelativeTime } from '../continue-section'
import { matchesChoice, PICKER_ITEM, PickerResults } from './picker-results'

interface AppHistoryPanelProps {
  app: DialogApp
  searchTerm: string
  currentId?: string | null
  onSelectNew: () => void
  onSelectConversation: (conversationId: string) => void
}

/** Stay in the picker on narrow screens. No history request is made on hover. */
export function AppHistoryPanel({
  app,
  searchTerm,
  currentId,
  onSelectNew,
  onSelectConversation,
}: AppHistoryPanelProps) {
  const { t } = useTranslation()
  const relativeTime = useRelativeTime()
  const { conversations, isLoading, isError, refetch, paging } =
    useFetchConversationsByDialog(app.id, currentId)
  const searching = searchTerm.trim().length > 0
  const titles = useConversationTitles(
    searching && paging.hasMore ? [app.id] : [],
  )
  const rows = (
    searching
      ? mergeConversations(conversations, ...titles.lists)
      : conversations
  )
    .filter(({ id }) => id.trim().length > 0)
    .map((conversation) => ({
      ...conversation,
      name:
        conversation.name?.trim() ||
        conversation.title?.trim() ||
        t('home.skillPanel.unnamedConversation'),
    }))
    .filter(({ name }) => matchesChoice(searchTerm, name))
    .sort((a, b) => b.update_time - a.update_time)

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="mb-space-xs w-full justify-start text-accent-fg"
        onClick={onSelectNew}
      >
        <Plus aria-hidden className="size-icon-sm" />
        {t('home.skillPanel.newConversation')}
      </Button>
      <PickerResults
        label={t('home.skillPanel.historyTitle', { name: app.name })}
        loading={isLoading || (titles.isSearching && !rows.length)}
        error={isError || (titles.isError && !rows.length)}
        errorMessage={t('home.history.loadFailed')}
        onRetry={() => (isError ? refetch() : titles.retries[0]?.())}
        empty={t(
          searching
            ? 'home.skillPanel.noHistoryMatch'
            : 'home.skillPanel.noHistory',
        )}
        footer={
          !searching ? (
            <ScrollLoadMore {...paging} />
          ) : titles.isSearching ? (
            <output className="flex min-h-[var(--control-height-sm)] items-center justify-center gap-space-xs text-xs text-fg-subtle">
              <Spinner size="sm" />
              {t('home.skillPanel.searchingHistory')}
            </output>
          ) : titles.isError ? (
            <ScrollLoadMore
              hasMore
              failed
              loading={false}
              onLoadMore={() => void titles.retries[0]?.()}
            />
          ) : null
        }
      >
        {rows.map((conversation) => (
          <li key={conversation.id}>
            <button
              type="button"
              data-picker-item=""
              aria-current={currentId === conversation.id ? 'true' : undefined}
              onClick={() => onSelectConversation(conversation.id)}
              className={PICKER_ITEM}
            >
              <MessageSquare
                aria-hidden
                className="size-icon-sm shrink-0 text-fg-subtle"
              />
              <span className="min-w-0 flex-1 truncate">
                {conversation.name}
              </span>
              <span className="max-w-[40%] truncate text-xs text-fg-subtle">
                {relativeTime(
                  conversation.update_time || conversation.update_date,
                )}
              </span>
              {currentId === conversation.id && (
                <Check
                  aria-hidden
                  className="size-icon-sm shrink-0 text-accent-fg"
                />
              )}
            </button>
          </li>
        ))}
      </PickerResults>
    </>
  )
}
