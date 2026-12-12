import { useTranslation } from 'react-i18next'
import { Check, MessageSquare, Plus } from 'lucide-react'
import { useFetchConversationsByDialog } from '@/hooks/use-chat-request'
import { Button } from '@/components/ui/button'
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
  const { conversations, isLoading, isError, refetch } =
    useFetchConversationsByDialog(app.id)
  const rows = conversations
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
        loading={isLoading}
        error={isError}
        errorMessage={t('home.history.loadFailed')}
        onRetry={refetch}
        empty={t(
          searchTerm.trim()
            ? 'home.skillPanel.noHistoryMatch'
            : 'home.skillPanel.noHistory',
        )}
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
