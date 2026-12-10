import { v4 as uuidv4 } from 'uuid'
import { modelIdentityPayload } from '@/lib/model-identity'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useModelIdentity } from '@/components/models/model-identity'
import type { ModelIdentitySnapshot } from '@/lib/model-identity'
import { conversationAPI } from '@/api/conversation'
import { useChatDraft } from '@/lib/chat/draft-store'
import {
  createTranscriptStore,
  type TranscriptStore,
} from '@/lib/chat/transcript-store'
import { toast } from '@/lib/toast'
import {
  assertSSEResponse,
  consumeStreamingAnswerChunk,
  createInitialStreamingAnswerState,
  getStreamingAnswerFailureNotice,
  readSSEStream,
  type SSEEnvelope,
} from '@/lib/streaming'
import { extractReferencesFromSSEData } from '@/utils/reference-replacer'
import { configSignature, type PreviewStatus } from '../editor-state'
import type { AppConfig, PreviewMessage } from '../types'
import { buildPrologueMessages } from '../utils'
interface PreviewOptions {
  dialogId: string | null
  savedConfig: AppConfig | null
  canSend: boolean
}
export interface PreviewRunDetails {
  modelIdentity?: ModelIdentitySnapshot
  model: string
  overrides: Record<string, number>
  knowledgeCount: number
  elapsedMs: number
  status: PreviewStatus
}

export type PreviewTranscript = TranscriptStore<PreviewMessage>

/**
 * Studio's test chat for one editor. The messages live in a transcript store
 * and the draft in its own store, not in this hook's state: a streamed chunk
 * renders the answer it belongs to and a key press the composer, and neither
 * renders the editor around them.
 */
export function useCreateAppPreview(options: PreviewOptions) {
  const { t } = useTranslation()
  const { label, provider } = useModelIdentity({
    reference: options.savedConfig?.llm_id,
  })
  const [transcript] = useState<PreviewTranscript>(() =>
    createTranscriptStore<PreviewMessage>(),
  )
  const { draft, setText: setDraft } = useChatDraft()
  const [status, setStatus] = useState<PreviewStatus>('idle')
  const [sessionSignature, setSessionSignature] = useState<string | null>(null)
  const [sessionDialogId, setSessionDialogId] = useState<string | null>(null)
  const [previewConversationId, setPreviewConversationId] = useState<
    string | null
  >(null)
  const [runDetails, setRunDetails] = useState<PreviewRunDetails | null>(null)
  const owner = useRef(0)
  const abortRef = useRef<AbortController | null>(null)
  const busyRef = useRef(false)
  const optionsRef = useRef(options)
  const conversationRef = useRef<string | null>(null)
  const initialized = useRef(false)
  const startedAt = useRef(0)
  const signatureRef = useRef<string | null>(null)
  const sessionDialogRef = useRef<string | null>(null)
  useLayoutEffect(() => {
    optionsRef.current = options
    signatureRef.current = sessionSignature
    sessionDialogRef.current = sessionDialogId
  }, [options, sessionSignature, sessionDialogId])

  useEffect(() => {
    if (!initialized.current && options.savedConfig) {
      initialized.current = true
      setSessionDialogId(options.dialogId)
      transcript.setMessages(
        buildPrologueMessages(options.savedConfig.prompt_config.prologue),
      )
      setSessionSignature(
        configSignature(options.savedConfig, t('chat.knowledgePrompt.block')),
      )
    }
  }, [options.savedConfig, options.dialogId, t, transcript])
  // Streamed text waits for a frame; an outcome (stopped, completed, failed)
  // is drawn together with the text that arrived before it, never ahead of it.
  const drawPending = useCallback(
    () => transcript.setMessages((messages) => messages),
    [transcript],
  )
  const handleStopOutput = useCallback(() => {
    owner.current++
    abortRef.current?.abort()
    abortRef.current = null
    drawPending()
    if (busyRef.current) {
      setStatus('interrupted')
      setRunDetails((previous) =>
        previous
          ? {
              ...previous,
              status: 'interrupted',
              elapsedMs: performance.now() - startedAt.current,
            }
          : previous,
      )
    }
    busyRef.current = false
  }, [drawPending])

  useEffect(
    () => () => handleStopOutput(),
    [options.dialogId, handleStopOutput],
  )
  useEffect(() => () => transcript.dispose(), [transcript])

  const handleResetPreview = useCallback(
    (snapshot?: AppConfig, applicationId?: string) => {
      handleStopOutput()
      const config = snapshot ?? optionsRef.current.savedConfig
      conversationRef.current = null
      setPreviewConversationId(null)
      setSessionDialogId(applicationId ?? optionsRef.current.dialogId)
      transcript.setMessages(
        config ? buildPrologueMessages(config.prompt_config.prologue) : [],
      )
      setSessionSignature(
        config
          ? configSignature(config, t('chat.knowledgePrompt.block'))
          : null,
      )
      setRunDetails(null)
      setStatus('idle')
      initialized.current = !!config
    },
    [handleStopOutput, t, transcript],
  )

  const handleSendPreviewMessage = useCallback(
    async (content: string, historyOverride?: PreviewMessage[]) => {
      const { dialogId, savedConfig, canSend } = optionsRef.current
      if (
        !content.trim() ||
        busyRef.current ||
        !canSend ||
        !dialogId ||
        !savedConfig
      )
        return
      if (
        sessionDialogRef.current !== dialogId ||
        (signatureRef.current &&
          signatureRef.current !==
            configSignature(savedConfig, t('chat.knowledgePrompt.block')))
      )
        return
      busyRef.current = true
      const run = ++owner.current
      const controller = new AbortController()
      abortRef.current = controller
      startedAt.current = performance.now()
      const settings = savedConfig.llm_setting
      const overrides: Record<string, number> = {}
      for (const key of [
        'temperature',
        'top_p',
        'presence_penalty',
        'frequency_penalty',
        'max_tokens',
      ] as const) {
        if (settings[`${key}_enabled`] && settings[key] !== undefined)
          overrides[key] = settings[key]!
      }
      const baseDetails = {
        model: savedConfig.llm_id,
        modelIdentity: { reference: savedConfig.llm_id, label, provider },
        overrides,
        knowledgeCount: savedConfig.kb_ids.length,
        elapsedMs: 0,
      }
      setRunDetails({ ...baseDetails, status: 'preparing' })
      setStatus('preparing')
      const history = historyOverride ?? transcript.getMessages()
      const assistantId = `preview-${run}-${uuidv4()}`
      let appended = false
      const finish = (nextStatus: PreviewStatus) => {
        if (owner.current !== run) return
        drawPending()
        setStatus(nextStatus)
        setRunDetails({
          ...baseDetails,
          status: nextStatus,
          elapsedMs: performance.now() - startedAt.current,
        })
      }
      try {
        let conversationId = conversationRef.current
        if (!conversationId) {
          const conversation = await conversationAPI.createConversation(
            dialogId,
            t('studio.editor.preview'),
          )
          if (owner.current !== run) return
          if (!conversation?.id) throw new Error('missing-conversation')
          conversationId = conversation.id
          conversationRef.current = conversationId
          setPreviewConversationId(conversationId)
        }
        if (owner.current !== run) return
        transcript.setMessages([
          ...history,
          {
            id: `user-${uuidv4()}`,
            role: 'user',
            content: content.trim(),
          },
          {
            id: assistantId,
            role: 'assistant',
            content: '',
            modelIdentity: baseDetails.modelIdentity,
          },
        ])
        appended = true
        // What was typed while the conversation was being created stays.
        if (draft.getState().trim() === content.trim()) setDraft('')
        setStatus('streaming')
        setRunDetails({ ...baseDetails, status: 'streaming' })
        const response = await conversationAPI.completion(
          {
            chat_id: dialogId,
            session_id: conversationId!,
            // 重试以本地分支替换服务端历史，避免同一问题被追加两次
            regenerate: Boolean(historyOverride),
            messages: [
              ...history
                .filter((message) => !message.id.startsWith('prologue-'))
                .map(({ role, content, modelIdentity }) => ({
                  role,
                  content,
                  ...modelIdentityPayload(modelIdentity),
                })),
              {
                role: 'user',
                content: content.trim(),
                ...modelIdentityPayload(baseDetails.modelIdentity),
              },
            ],
            quote: savedConfig.prompt_config.quote,
          },
          { signal: controller.signal },
        )
        if (owner.current !== run) return
        await assertSSEResponse(response)
        let streamState = createInitialStreamingAnswerState()
        await readSSEStream<SSEEnvelope>(response, {
          signal: controller.signal,
          onEvent: (data) => {
            if (owner.current !== run) return
            const chunk = consumeStreamingAnswerChunk(streamState, data)
            streamState = chunk.nextState
            if (chunk.isDone) return
            const references = extractReferencesFromSSEData(chunk.payload)
            transcript.setMessages(
              (previous) =>
                previous.map((message) =>
                  message.id === assistantId
                    ? {
                        ...message,
                        content: streamState.content,
                        thinking: streamState.thinking,
                        ...(references.length ? { references } : {}),
                      }
                    : message,
                ),
              // Kept at once, drawn with the next frame.
              { defer: true },
            )
          },
        })
        const failure = getStreamingAnswerFailureNotice(streamState)
        finish(
          failure === 'chat.stream.interrupted'
            ? 'interrupted'
            : failure
              ? 'failed'
              : 'completed',
        )
      } catch {
        if (owner.current !== run) return
        finish(controller.signal.aborted ? 'interrupted' : 'failed')
        if (!appended) toast.error(t('studio.editor.sessionFailed'))
      } finally {
        if (owner.current === run) {
          abortRef.current = null
          busyRef.current = false
        }
      }
    },
    [t, label, provider, transcript, draft, setDraft, drawPending],
  )

  const handleRetryPreview = useCallback(() => {
    const messages = transcript.getMessages()
    const index = messages.findLastIndex((message) => message.role === 'user')
    if (index >= 0)
      void handleSendPreviewMessage(
        messages[index].content,
        messages.slice(0, index),
      )
  }, [handleSendPreviewMessage, transcript])

  return {
    transcript,
    draft,
    status,
    isStreaming: status === 'preparing' || status === 'streaming',
    sessionSignature,
    sessionDialogId,
    previewConversationId,
    runDetails,
    handleSendPreviewMessage,
    handleStopOutput,
    handleResetPreview,
    handleRetryPreview,
  }
}
