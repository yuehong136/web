import { useCallback, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { conversationAPI } from '@/api/conversation'
import type { DialogConversationSummary } from '@/api/conversation'
import { changeConversationLists } from '@/hooks/use-chat-request'
import { toast } from '@/lib/toast'
import type { ExploreConversation } from './use-explore-conversation'

type Names = Readonly<Record<string, string>>

/** Without the entry for `id`, provided it still is `name`. */
const withoutName = (names: Names, id: string, name = names[id]): Names => {
  if (!(id in names) || names[id] !== name) return names
  const rest = { ...names }
  delete rest[id]
  return rest
}

/**
 * Create, rename and delete from the topic list. A new name and a removed row
 * show at once, over the list the server sent, so taking them back after a
 * failure cannot undo what the list has learned meanwhile. The handlers the
 * sidebar panel receives stay the same between renders, because it is drawn
 * again when one of its props changes.
 */
export function useExploreConversationChanges({
  conversation,
  conversations: listed,
  selectedApp,
  openConversation,
}: {
  conversation: ExploreConversation
  /** The topic list as the server knows it. */
  conversations: DialogConversationSummary[]
  selectedApp: string
  /** Opens a conversation of the app, or a new chat without one. */
  openConversation: (id?: string) => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const {
    activeConversationKey,
    captureSession,
    selectedConversationDetail,
    setSelectedConversationDetail,
  } = conversation
  const [names, setNames] = useState<Names>({})
  const [failedNames, setFailedNames] = useState<Names>({})
  /** Being deleted, or deleted: an id never comes back. */
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set())

  const conversations = useMemo(
    () =>
      listed
        .filter(({ id }) => !removed.has(id))
        .map((item) =>
          names[item.id] ? { ...item, name: names[item.id] } : item,
        ),
    [listed, names, removed],
  )

  // 新建对话
  const create = useCallback(async () => {
    if (!selectedApp) return
    const isCurrent = captureSession()
    try {
      const session = await conversationAPI.createConversation(
        selectedApp,
        t('explore.conversations.fallbackName'),
      )
      if (!session?.id) return
      changeConversationLists(queryClient, selectedApp, {
        type: 'created',
        session,
      })
      if (isCurrent()) openConversation(session.id)
    } catch (error) {
      console.error('Failed to create conversation:', error)
    }
  }, [captureSession, openConversation, queryClient, selectedApp, t])

  // 重命名对话
  const rename = useCallback(
    async (id: string, name: string, previous: string) => {
      setFailedNames((failed) => withoutName(failed, id))
      setNames((current) => ({ ...current, [id]: name }))
      try {
        await conversationAPI.renameConversation(selectedApp, id, name)
        changeConversationLists(queryClient, selectedApp, {
          type: 'renamed',
          id,
          name,
        })
        setSelectedConversationDetail((detail) =>
          detail?.id === id ? { ...detail, name } : detail,
        )
      } catch {
        setFailedNames((failed) => ({ ...failed, [id]: name }))
        toast.error(t('explore.conversations.renameFailed', { name: previous }))
      }
      // A later rename of the same conversation shows its own name.
      setNames((current) => withoutName(current, id, name))
    },
    [queryClient, selectedApp, setSelectedConversationDetail, t],
  )
  const discardRename = useCallback(
    (id: string) => setFailedNames((failed) => withoutName(failed, id)),
    [],
  )

  const remove = useCallback(
    async (id: string, name: string, neighbour?: string) => {
      setRemoved((ids) => new Set(ids).add(id))
      if (activeConversationKey === id) openConversation(neighbour)
      try {
        await conversationAPI.removeConversations(selectedApp, [id])
        changeConversationLists(queryClient, selectedApp, {
          type: 'removed',
          id,
        })
        toast.success(t('explore.conversations.deleted'))
      } catch {
        setRemoved((ids) => new Set([...ids].filter((other) => other !== id)))
        toast.error(t('explore.conversations.deleteFailed', { name }))
      }
    },
    [activeConversationKey, openConversation, queryClient, selectedApp, t],
  )

  const open = selectedConversationDetail
  return {
    conversations,
    /** The open conversation's name, as the list shows it. */
    title: (open?.id && names[open.id]) || open?.name,
    failedNames,
    create,
    rename,
    discardRename,
    remove,
  }
}
