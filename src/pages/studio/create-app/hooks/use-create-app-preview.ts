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
import { prepareAutoRead } from '@/lib/auto-read'
import { toast } from '@/lib/toast'
import {
  assertSSEResponse,
  consumeStreamingAnswerChunk,
  createInitialStreamingAnswerState,
  getStreamingAnswerFailureNotice,
  readSSEStream,
  type SSEEnvelope,
} from '@/lib/streaming'
import {
  mergeFrameReferences,
  readFrameReferences,
} from '@/lib/chat/answer-references'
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
  const settleAnswer = useCallback(
    (runPhase: 'completed' | 'interrupted' | 'failed' | 'locallyStopped') =>
      transcript.setMessages((messages) => {
        const last = messages.at(-1)
        if (last?.runPhase !== 'running') return messages
        return [...messages.slice(0, -1), { ...last, runPhase }]
      }),
    [transcript],
  )
  const handleStopOutput = useCallback(() => {
    owner.current++
    abortRef.current?.abort()
    abortRef.current = null
    if (busyRef.current) {
      settleAnswer('locallyStopped')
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
  }, [settleAnswer])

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
    async (
      content: string,
      historyOverride?: PreviewMessage[],
      questionId?: string,
    ) => {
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
      const voice = savedConfig.prompt_config.tts
        ? prepareAutoRead()
        : undefined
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
      let streamState = createInitialStreamingAnswerState()
      const finish = (nextStatus: 'completed' | 'interrupted' | 'failed') => {
        if (owner.current !== run || !busyRef.current) return
        busyRef.current = false
        abortRef.current = null
        settleAnswer(nextStatus)
        if (nextStatus === 'completed') void voice?.read(assistantId)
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
        const question = {
          id: questionId || `user-${uuidv4()}`,
          role: 'user' as const,
          content: content.trim(),
        }
        transcript.setMessages([
          ...history,
          { ...question, modelIdentity: baseDetails.modelIdentity },
          {
            id: assistantId,
            role: 'assistant',
            runPhase: 'running',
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
                .map(({ id, role, content, modelIdentity }) => ({
                  ...(role === 'user' ? { id } : {}),
                  role,
                  content,
                  ...modelIdentityPayload(modelIdentity),
                })),
              {
                ...question,
                ...modelIdentityPayload(baseDetails.modelIdentity),
              },
            ],
            quote: savedConfig.prompt_config.quote,
          },
          { signal: controller.signal },
        )
        if (owner.current !== run) return
        await assertSSEResponse(response)
        await readSSEStream<SSEEnvelope>(response, {
          signal: controller.signal,
          onEvent: (data) => {
            if (owner.current !== run || streamState.phase !== 'streaming')
              return
            const chunk = consumeStreamingAnswerChunk(streamState, data, {
              textMode: 'rest',
            })
            streamState = chunk.nextState
            if (chunk.isDone) {
              // The server already confirmed persistence; do not wait for a socket close.
              finish('completed')
              controller.abort()
              return
            }
            const references =
              streamState.failure?.kind === 'error_frame'
                ? null
                : readFrameReferences(chunk.payload)
            transcript.setMessages(
              (previous) =>
                previous.map((message) =>
                  message.id === assistantId
                    ? {
                        ...message,
                        content: streamState.content,
                        thinking: streamState.thinking,
                        references: mergeFrameReferences(
                          message.references ?? [],
                          references,
                          chunk.isFinal && !streamState.failure,
                        ),
                      }
                    : message,
                ),
              // Kept at once, drawn with the next frame.
              { defer: true },
            )
            const failure = getStreamingAnswerFailureNotice(streamState)
            if (failure) {
              finish(
                failure === 'chat.stream.failed' ? 'failed' : 'interrupted',
              )
              controller.abort()
            }
          },
        })
        // final:true supplies an answer snapshot, only data:true confirms completion.
        if (!controller.signal.aborted) finish('interrupted')
      } catch {
        if (owner.current !== run || controller.signal.aborted) return
        finish(streamState.content.trim() ? 'interrupted' : 'failed')
        if (!appended) toast.error(t('studio.editor.sessionFailed'))
      }
    },
    [t, label, provider, transcript, draft, setDraft, settleAnswer],
  )

  const handleRetryPreview = useCallback(() => {
    const messages = transcript.getMessages()
    const index = messages.findLastIndex((message) => message.role === 'user')
    if (index >= 0)
      void handleSendPreviewMessage(
        messages[index].content,
        messages.slice(0, index),
        messages[index].id,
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
