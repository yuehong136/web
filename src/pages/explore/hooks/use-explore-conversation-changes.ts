import { useCallback, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { conversationAPI } from '@/api/conversation'
import { changeConversationLists } from '@/hooks/use-chat-request'
import { toast } from '@/lib/toast'
import type { ExploreConversation } from './use-explore-conversation'

/**
 * Create, rename and delete from the topic list. The list shows a confirmed
 * change at once. The handlers the sidebar panel receives stay the same
 * between renders, because it is drawn again when one of its props changes.
 */
export function useExploreConversationChanges({
  conversation,
  selectedApp,
  clearUploadFiles,
}: {
  conversation: ExploreConversation
  selectedApp: string
  clearUploadFiles: () => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const {
    activeConversationKey,
    captureSession,
    fetchConversationDetail,
    resetConversation,
    selectedConversationDetail,
    setSelectedConversationDetail,
  } = conversation
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [newName, setNewName] = useState('')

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
      if (!isCurrent()) return
      clearUploadFiles()
      void fetchConversationDetail(selectedApp, session.id)
    } catch (error) {
      console.error('Failed to create conversation:', error)
    }
  }, [
    captureSession,
    clearUploadFiles,
    fetchConversationDetail,
    queryClient,
    selectedApp,
    t,
  ])

  // 重命名对话
  const startRename = useCallback((conversationId: string, name: string) => {
    setRenamingId(conversationId)
    setNewName(name)
  }, [])
  const closeRename = () => {
    setRenamingId(null)
    setNewName('')
  }
  const confirmRename = async () => {
    const name = newName.trim()
    if (!renamingId || !name || !selectedApp) return
    const isCurrent = captureSession()
    try {
      await conversationAPI.renameConversation(selectedApp, renamingId, name)
      changeConversationLists(queryClient, selectedApp, {
        type: 'renamed',
        id: renamingId,
        name,
      })
      if (!isCurrent()) return
      if (selectedConversationDetail?.id === renamingId)
        setSelectedConversationDetail((prev) =>
          prev ? { ...prev, name } : prev,
        )
      closeRename()
    } catch (error) {
      console.error('Failed to rename conversation:', error)
    }
  }

  const remove = useCallback(
    async (conversationId: string) => {
      const isCurrent = captureSession()
      try {
        await conversationAPI.removeConversations(selectedApp, [conversationId])
        changeConversationLists(queryClient, selectedApp, {
          type: 'removed',
          id: conversationId,
        })
        if (isCurrent() && activeConversationKey === conversationId) {
          resetConversation()
          clearUploadFiles()
        }
        toast.success(t('explore.conversations.deleted'))
      } catch (error) {
        console.error('Failed to delete conversation:', error)
        toast.error(t('explore.conversations.deleteFailed'))
      }
    },
    [
      activeConversationKey,
      captureSession,
      clearUploadFiles,
      queryClient,
      resetConversation,
      selectedApp,
      t,
    ],
  )

  return {
    create,
    remove,
    startRename,
    confirmRename,
    closeRename,
    renamingId,
    newName,
    setNewName,
  }
}
