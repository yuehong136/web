import { useRef, useState } from 'react'
import { Edit3, Plus, Trash2 } from 'lucide-react'
import type { TFunction } from 'i18next'
import type { DialogConversationSummary } from '@/api/conversation'
import {
  ConversationList,
  type ConversationListItem,
} from '@/components/patterns/conversation-list'
import { ScrollLoadMore } from '@/components/patterns/scroll-load-more'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { ROUTES } from '@/constants'
import { conversationPath } from '@/lib/conversation-address'
import type { ListPaging } from '@/hooks/use-chat-request'
import {
  ConversationDateGroup,
  getConversationDateGroup,
} from '@/utils/conversation-utils'
import { translateConversationGroup } from './conversation-group-label'

/** Conversation times come in seconds or milliseconds. */
const toMilliseconds = (time: number) =>
  time > 1_000_000_000_000 ? time : time * 1000

export interface ExploreTopicsProps {
  appId: string
  conversations: DialogConversationSummary[]
  paging: ListPaging
  activeKey?: string
  /** Names that could not be saved, by conversation. */
  failedNames: Readonly<Record<string, string>>
  t: TFunction
  onCreate: () => void
  onRename: (id: string, name: string, previous: string) => void
  onDiscardRename: (id: string) => void
  /** `neighbour` is the conversation listed next to it, if there is one. */
  onDelete: (id: string, name: string, neighbour?: string) => void
}

/** The app's conversations, newest first, renamed in place and deleted here. */
export function ExploreTopics({
  appId,
  conversations,
  paging,
  activeKey,
  failedNames,
  t,
  onCreate,
  onRename,
  onDiscardRename,
  onDelete,
}: ExploreTopicsProps) {
  const root = useRef<HTMLDivElement>(null)
  const [deleting, setDeleting] = useState<{
    item: ConversationListItem
    trigger: HTMLElement | null
  } | null>(null)
  // Apart from what is asked about, which the closing dialog still shows.
  const [asking, setAsking] = useState(false)
  const items = [...conversations]
    .sort(
      (a, b) => toMilliseconds(b.update_time) - toMilliseconds(a.update_time),
    )
    .map((conversation) => ({
      key: conversation.id,
      label: conversation.name || t('explore.conversations.fallbackName'),
      group: getConversationDateGroup(conversation.update_time),
      href: conversationPath(ROUTES.EXPLORE, appId, conversation.id),
    }))

  const confirmDelete = () => {
    setAsking(false)
    if (!deleting) return
    const { key, label } = deleting.item
    const index = items.findIndex((item) => item.key === key)
    // A refetch can remove the target while the confirmation is open.
    const neighbour =
      index < 0 ? activeKey : (items[index + 1] ?? items[index - 1])?.key
    if (index >= 0) onDelete(key, label, neighbour)
    // The row leaves with the menu button that asked. Its neighbour, or the
    // new-conversation button above the list, takes the keyboard.
    requestAnimationFrame(() => {
      const rows = [
        ...(root.current?.querySelectorAll<HTMLElement>(
          '[data-conversation]',
        ) ?? []),
      ]
      const next =
        rows.find(({ dataset }) => dataset.conversation === neighbour) ??
        root.current?.querySelector('button')
      next?.focus()
    })
  }

  return (
    <div ref={root}>
      <ConversationList
        activeKey={activeKey}
        creation={{
          icon: <Plus aria-hidden="true" />,
          label: t('explore.conversations.new'),
          onClick: onCreate,
        }}
        groupLabel={(group) =>
          translateConversationGroup(group as ConversationDateGroup, t)
        }
        items={items}
        actionsLabel={(item) =>
          t('explore.conversations.actions', { name: item.label })
        }
        rename={{
          label: t('explore.conversations.rename'),
          icon: <Edit3 aria-hidden="true" className="size-icon-sm" />,
          fieldLabel: (item) =>
            t('explore.conversations.renameField', { name: item.label }),
          onSave: (item, name) => onRename(item.key, name, item.label),
          failed: failedNames,
          failedLabel: t('explore.conversations.renameRetry'),
          onDiscard: onDiscardRename,
        }}
        actions={[
          {
            key: 'delete',
            label: t('explore.conversations.delete'),
            icon: <Trash2 aria-hidden="true" className="size-icon-sm" />,
            danger: true,
            onSelect: (item, trigger) => {
              setDeleting({ item, trigger })
              setAsking(true)
            },
          },
        ]}
        footer={<ScrollLoadMore {...paging} />}
      />
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t('explore.conversations.deleteTitle', {
          name: deleting?.item.label,
        })}
        description={t('explore.conversations.deleteDescription')}
        confirmLabel={t('explore.conversations.delete')}
        variant="destructive"
        icon={<Trash2 />}
        returnFocus={deleting?.trigger}
        onConfirm={confirmDelete}
      />
    </div>
  )
}
