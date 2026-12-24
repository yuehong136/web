import { v4 as uuidv4 } from 'uuid'
import { modelIdentityPayload } from '@/lib/model-identity'
import { useModelIdentity } from '@/components/models/model-identity'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { conversationAPI } from '@/api/conversation'
import type { ChatServiceRequest, UploadedFileInfo } from '@/config/chat'
import { prepareAutoRead } from '@/lib/auto-read'
import type { ChatSettings } from '@/components/chat/ChatSettingsPanel'
import type {
  ExploreConversation,
  ExploreMessage,
} from '@/pages/explore/hooks/use-explore-conversation'
import { consumeExploreResponse } from '@/pages/explore/hooks/explore-stream'
interface ExploreSendOptions {
  conversation: ExploreConversation
  selectedApp: string
  selectedModel: string | null
  appModelReference?: string
  settings: ChatSettings
  enableReasoning: boolean
  enableInternet: boolean
  uploadedAttachments: UploadedFileInfo[]
  clearUploadFiles: () => void
  setInputValue: (value: string) => void
  refetchConversations: () => unknown
}

const messageId = () => `msg-${uuidv4()}`

/** Domain send orchestration; session ownership guards every asynchronous write. */
export function useExploreSend({
  conversation,
  selectedApp,
  selectedModel,
  appModelReference,
  settings,
  enableReasoning,
  enableInternet,
  uploadedAttachments,
  clearUploadFiles,
  setInputValue,
  refetchConversations,
}: ExploreSendOptions) {
  const { t } = useTranslation()
  const reference = selectedModel || 'gpt-4o-mini'
  const { label, provider } = useModelIdentity({ reference })
  const { label: appLabel, provider: appProvider } = useModelIdentity({
    reference: appModelReference,
  })
  return useCallback(
    async (
      message: string,
      baseMessages?: ExploreMessage[],
      overrideFiles?: UploadedFileInfo[],
    ) => {
      if (conversation.isStreaming || conversation.isLoadingConversation) return
      const pendingFiles = overrideFiles ?? uploadedAttachments
      const normalized = message.trim()
      const content =
        normalized ||
        (pendingFiles.length ? t('explore.attachmentOnlyPrompt') : '')
      if (!content) return
      const assistantId = messageId()
      const questionId = messageId()
      const run = conversation.beginRun(assistantId)
      if (!run) return
      const voice = selectedApp && settings.tts ? prepareAutoRead() : undefined
      let completed = false
      const previous = baseMessages ?? conversation.transcript.getMessages()
      const updated: ExploreMessage[] = [
        ...previous,
        { role: 'user', content, files: pendingFiles, id: questionId },
      ]
      conversation.transcript.setMessages([
        ...updated,
        {
          role: 'assistant',
          modelIdentity: {},
          content: '',
          id: assistantId,
          runPhase: 'running',
          references: [],
        },
      ])
      // Asking an earlier question again sends nothing from the composer,
      // so what is being written there stays.
      if (!baseMessages) setInputValue('')
      if (!overrideFiles?.length) clearUploadFiles()
      let conversationId = conversation.selectedConversationDetail?.id
      const seed = normalized || pendingFiles[0]?.name || content
      const name = seed.slice(0, 50) + (seed.length > 50 ? '...' : '')

      try {
        if (!conversationId && selectedApp) {
          try {
            const created = await conversationAPI.createConversation(
              selectedApp,
              name,
            )
            if (!run.isCurrent()) return
            if (typeof created?.id === 'string' && created.id) {
              conversationId = created.id
              conversation.setActiveConversationKey(created.id)
              conversation.setSelectedConversationDetail({
                id: created.id,
                name,
                update_time: created.update_time,
              })
              void refetchConversations()
            }
          } catch {
            // The existing direct-chat fallback remains available if creation fails.
          }
        } else if (
          !previous.some((item) => item.role === 'user') &&
          conversation.activeConversationKey &&
          selectedApp
        ) {
          try {
            await conversationAPI.renameConversation(
              selectedApp,
              conversation.activeConversationKey,
              name,
            )
            if (!run.isCurrent()) return
            conversation.setSelectedConversationDetail((detail) =>
              detail ? { ...detail, name } : detail,
            )
            void refetchConversations()
          } catch {
            // A failed title update does not discard the user's question.
          }
        }
        if (!run.isCurrent()) return
        const signal = run.controller.signal
        let response: Response
        if (conversationId && selectedApp) {
          run.update({
            turn: { id: questionId },
            modelIdentity: {
              reference: appModelReference,
              label: appLabel,
              provider: appProvider,
            },
          })
          const params: Parameters<typeof conversationAPI.completion>[0] = {
            chat_id: selectedApp,
            session_id: conversationId,
            // 基于更早的消息重新生成时，以本地分支替换服务端历史
            regenerate: Boolean(baseMessages),
            messages: updated.map((item, index) => ({
              role: item.role,
              content: item.content,
              id: item.id,
              ...modelIdentityPayload(
                index === updated.length - 1
                  ? {
                      reference: appModelReference,
                      label: appLabel,
                      provider: appProvider,
                    }
                  : item.modelIdentity,
              ),
              ...(item.files?.length ? { files: item.files } : {}),
            })),
            quote: settings.quote,
            reasoning: enableReasoning,
            internet: enableInternet,
            ...(settings.metadataFilterMode === 'manual' &&
            settings.metadataCondition.conditions?.length
              ? { metadata_condition: settings.metadataCondition }
              : {}),
          }
          response = await conversationAPI.completion(params, { signal })
        } else {
          run.update({ modelIdentity: { reference, label, provider } })
          const request: ChatServiceRequest = {
            prompt: '',
            messages: updated.map((item) => ({
              role: item.role,
              content: item.content,
            })),
            llm_name: selectedModel || 'gpt-4o-mini',
            stream: true,
            gen_conf: {},
            tavily_api_key: '',
          }
          response = await conversationAPI.chatServiceStream(request, {
            signal,
          })
        }
        if (!run.isCurrent()) {
          void response.body?.cancel().catch(() => undefined)
          return
        }
        await consumeExploreResponse(response, signal, (state) => {
          completed = state.phase === 'completed'
          run.update({
            content: state.answer.content,
            thinking: state.answer.thinking,
            references: state.references,
            runPhase: state.phase,
          })
        })
        if (completed && run.isCurrent()) void voice?.read(assistantId)
      } catch {
        run.update({ runPhase: 'failed' })
      } finally {
        run.finish()
      }
    },
    [
      conversation,
      selectedApp,
      selectedModel,
      reference,
      appModelReference,
      appLabel,
      appProvider,
      label,
      provider,
      settings,
      enableReasoning,
      enableInternet,
      uploadedAttachments,
      clearUploadFiles,
      setInputValue,
      refetchConversations,
      t,
    ],
  )
}
