import { v4 as uuidv4 } from 'uuid'
import { modelIdentityPayload } from '@/lib/model-identity'
import { useModelIdentity } from '@/components/models/model-identity'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { conversationAPI } from '@/api/conversation'
import type { ChatServiceRequest, UploadedFileInfo } from '@/config/chat'
import { prepareAutoRead } from '@/lib/auto-read'
import { docIdsPayload, type TurnOptions } from '@/lib/chat/document-scope'
import { splitQuote } from '@/lib/chat/quoted-question'
import { savedAnswer, withoutUnanswered } from '@/lib/chat/session-turn'
import type { ChatSettings } from '@/components/chat/ChatSettingsPanel'
import type {
  ExploreConversation,
  ExploreMessage,
  ExploreRunOptions,
} from '@/pages/explore/hooks/use-explore-conversation'
import { consumeExploreResponse } from '@/pages/explore/hooks/explore-stream'
import { isUnfinished } from '@/pages/explore/unfinished-threads'

interface ExploreSendOptions extends TurnOptions {
  conversation: ExploreConversation
  selectedApp: string
  selectedModel: string | null
  appModelReference?: string
  settings: ChatSettings
  /** The app searches datasets, so a question can be limited to documents. */
  canSearch: boolean
  enableInternet: boolean
  uploadedAttachments: UploadedFileInfo[]
  clearUploadFiles: () => void
  setInputValue: (value: string) => void
  refetchConversations: () => unknown
}

/**
 * A question that does not come from the composer: asked again, edited, or
 * out of the queue. What is being written there stays.
 */
export interface ExploreQuestion
  extends TurnOptions, Pick<ExploreRunOptions, 'restore' | 'edited'> {
  /** The turns before it, when it takes the place of the ones after them. */
  base?: ExploreMessage[]
  questionId?: string
  files?: UploadedFileInfo[]
}

export type ExploreSend = (
  message: string,
  question?: ExploreQuestion,
) => Promise<void> | false

const messageId = () => `msg-${uuidv4()}`

/**
 * Domain send orchestration; session ownership guards every asynchronous
 * write. Returns false, at once, when the question is not accepted.
 */
export function useExploreSend({
  conversation,
  selectedApp,
  selectedModel,
  appModelReference,
  settings,
  canSearch,
  retrievalDepth,
  docIds,
  enableInternet,
  uploadedAttachments,
  clearUploadFiles,
  setInputValue,
  refetchConversations,
}: ExploreSendOptions): ExploreSend {
  const { t } = useTranslation()
  const reference = selectedModel || 'gpt-4o-mini'
  const { label, provider } = useModelIdentity({ reference })
  const { label: appLabel, provider: appProvider } = useModelIdentity({
    reference: appModelReference,
  })
  return useCallback(
    (message, question) => {
      if (conversation.isStreaming || conversation.isLoadingConversation)
        return false
      const pendingFiles = question
        ? (question.files ?? [])
        : uploadedAttachments
      const normalized = message.trim()
      const content =
        normalized ||
        (pendingFiles.length ? t('explore.attachmentOnlyPrompt') : '')
      if (!content) return false
      const base = question?.base
      const chosen: TurnOptions = !selectedApp
        ? {}
        : (question ?? { retrievalDepth, docIds })
      const depth = chosen.retrievalDepth
      const scope =
        canSearch && chosen.docIds?.length ? chosen.docIds : undefined
      const assistantId = messageId()
      const questionId = question?.questionId || messageId()
      const run = conversation.beginRun(assistantId, {
        regenerate: base !== undefined,
        restore: question?.restore,
        edited: question?.edited,
      })
      if (!run) return false
      const voice = selectedApp && settings.tts ? prepareAutoRead() : undefined
      let completed = false
      const previous = base ?? conversation.transcript.getMessages()
      const updated: ExploreMessage[] = [
        ...previous,
        {
          role: 'user',
          content,
          files: pendingFiles,
          id: questionId,
          retrievalDepth: depth,
          docIds: scope,
        },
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
      if (!question) {
        setInputValue('')
        clearUploadFiles()
      }
      let conversationId = conversation.selectedConversationDetail?.id
      const seed =
        splitQuote(normalized).question || pendingFiles[0]?.name || content
      const name = seed.slice(0, 50) + (seed.length > 50 ? '...' : '')

      const answer = async () => {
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
            // Its first question names a conversation; asked again, it keeps
            // the name it has, which may be the reader's own.
            !base &&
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
            const history = run.replacesHistory
              ? withoutUnanswered(updated, isUnfinished)
              : updated
            const params: Parameters<typeof conversationAPI.completion>[0] = {
              chat_id: selectedApp,
              session_id: conversationId,
              // 基于更早的消息重新生成时，以本地分支替换服务端历史
              regenerate: run.replacesHistory,
              messages: history.map((item, index) => ({
                role: item.role,
                content: item.content,
                id: item.id,
                ...savedAnswer(item.turn),
                ...modelIdentityPayload(
                  index === history.length - 1
                    ? {
                        reference: appModelReference,
                        label: appLabel,
                        provider: appProvider,
                      }
                    : item.modelIdentity,
                ),
                ...(item.files?.length ? { files: item.files } : {}),
                ...docIdsPayload(item.docIds),
              })),
              quote: settings.quote,
              ...(depth === undefined ? {} : { reasoning: depth }),
              internet: enableInternet,
              ...(settings.metadataFilterMode === 'manual' &&
              settings.metadataCondition.conditions?.length
                ? { metadata_condition: settings.metadataCondition }
                : {}),
            }
            response = await conversationAPI.completion(params, { signal })
          } else {
            // Direct chat searches nothing, so it can honour neither a depth
            // nor a choice of documents. Leave a failed turn available for
            // retry if session creation failed.
            if (depth !== undefined || scope) {
              run.update({ runPhase: 'failed' })
              return
            }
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
      }
      return answer()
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
      canSearch,
      retrievalDepth,
      docIds,
      enableInternet,
      uploadedAttachments,
      clearUploadFiles,
      setInputValue,
      refetchConversations,
      t,
    ],
  )
}
