import { storedTurns, type SessionTurn } from '@/lib/chat/session-turn'
import { alignHistoryReferences } from '@/pages/home/utils/chat-reference-helpers'
import { v4 as uuidv4 } from 'uuid'
import { useCallback, useEffect, useRef, useState } from 'react'
import { historyModelIdentities } from '@/lib/model-identity'
import { useQueryClient } from '@tanstack/react-query'
import { conversationAPI } from '@/api/conversation'
import type { UploadedFileInfo } from '@/config/chat'
import { useChatAbortController } from '@/hooks/use-chat-abort-controller'
import { chatKeys } from '@/hooks/use-chat-request'
import {
  createTranscriptStore,
  type TranscriptStore,
} from '@/lib/chat/transcript-store'
import {
  isRunTerminal,
  transitionRunPhase,
  type RunPhase,
} from '@/lib/streaming'
import { useAuthStore } from '@/stores/auth'
import type { ReferenceChunk } from '@/utils/reference-replacer'
export interface ExploreMessage {
  turn?: SessionTurn
  modelIdentity?: import('@/lib/model-identity').ModelIdentitySnapshot
  role: 'user' | 'assistant'
  content: string
  id?: string
  references?: ReferenceChunk[]
  thinking?: string
  thinkingComplete?: boolean
  files?: UploadedFileInfo[]
  /** Missing on history when the server did not persist a confirmed outcome. */
  runPhase?: RunPhase
}

/**
 * The row a message is shown in. Stored history can come without ids, and
 * gives the question and the answer of a turn the same one, so the role is
 * part of the key and the position stands in for a missing id. The ids
 * themselves stay as the server sent them: they go back with the next request.
 */
export const exploreMessageKey = (message: ExploreMessage, index: number) =>
  `${message.role}_${message.id || index}`

export type ExploreTranscript = TranscriptStore<ExploreMessage>

export const createExploreTranscript = (
  initial: ExploreMessage[] = [],
): ExploreTranscript => createTranscriptStore(initial, exploreMessageKey)

type ExploreRunUpdate = Partial<
  Pick<
    ExploreMessage,
    | 'content'
    | 'thinking'
    | 'references'
    | 'runPhase'
    | 'modelIdentity'
    | 'turn'
  >
>

interface ConversationDetail {
  reference?: unknown[]
  id?: string
  name?: string
  update_time?: number
  messages?: {
    role?: string
    model_identity?: unknown
    content?: string
    id?: string
    reference?: { chunks?: ReferenceChunk[] }
    files?: UploadedFileInfo[]
  }[]
}

/**
 * Own history and stream updates for exactly one selected conversation. The
 * messages live in a transcript store, not in this hook's state, so a
 * streamed chunk renders the answer it belongs to and not the page.
 */
export function useExploreConversation() {
  const queryClient = useQueryClient()
  const [transcript] = useState(createExploreTranscript)
  const [selectedConversationDetail, setSelectedConversationDetail] =
    useState<ConversationDetail | null>(null)
  const [activeConversationKey, setActiveConversationKey] = useState<string>()
  const [isStreaming, setIsStreaming] = useState(false)
  const [isLoadingConversation, setIsLoadingConversation] = useState(false)
  const generation = useRef(0)
  const [historyScope] = useState(() => uuidv4())
  const identityGeneration = useRef(0)
  const activeRun = useRef<{
    messageId: string
    phase: RunPhase
    projection: ExploreRunUpdate
  } | null>(null)
  const { createController, abort } = useChatAbortController()

  const captureSession = useCallback(() => {
    const current = generation.current
    const identity = useAuthStore.getState()
    return () => {
      const latest = useAuthStore.getState()
      return (
        current === generation.current &&
        identity.token === latest.token &&
        identity.user?.id === latest.user?.id &&
        identity.user?.tenant_id === latest.user?.tenant_id &&
        identity.tenant?.id === latest.tenant?.id
      )
    }
  }, [])

  const invalidateSession = useCallback(() => {
    activeRun.current = null
    generation.current++
    abort()
  }, [abort])

  const abortChat = useCallback(() => {
    const run = activeRun.current
    if (run) {
      const projection = { ...run.projection }
      const phase = transitionRunPhase(run.phase, 'locallyStopped')
      transcript.setMessages((previous) =>
        previous.map((message) =>
          message.role === 'assistant' && message.id === run.messageId
            ? {
                ...message,
                ...projection,
                runPhase: transitionRunPhase(
                  message.runPhase ?? 'running',
                  phase as Exclude<RunPhase, 'running'>,
                ),
              }
            : message,
        ),
      )
    }
    invalidateSession()
    setIsStreaming(false)
  }, [invalidateSession, transcript])

  const beginRun = useCallback(
    (messageId: string) => {
      if (activeRun.current) return null
      generation.current++
      const run = {
        messageId,
        phase: 'running' as RunPhase,
        projection: {} as ExploreRunUpdate,
      }
      activeRun.current = run
      const controller = createController()
      const isCurrent = captureSession()
      setIsStreaming(true)
      return {
        controller,
        isCurrent,
        update: (next: ExploreRunUpdate) => {
          if (!isCurrent() || isRunTerminal(run.phase)) return
          run.phase = next.runPhase ?? run.phase
          run.projection = { ...run.projection, ...next }
          const projection = run.projection
          transcript.setMessages(
            (previous) =>
              previous.map((message) =>
                message.role === 'assistant' &&
                message.id === messageId &&
                (!message.runPhase || !isRunTerminal(message.runPhase))
                  ? { ...message, ...projection }
                  : message,
              ),
            // Streamed text is shown with the next frame; an outcome at once.
            { defer: next.runPhase === 'running' },
          )
        },
        finish: () => {
          if (!isCurrent()) return
          activeRun.current = null
          setIsStreaming(false)
        },
      }
    },
    [captureSession, createController, transcript],
  )

  const resetConversation = useCallback(
    (id?: string) => {
      abortChat()
      setIsLoadingConversation(false)
      setActiveConversationKey(id)
      setSelectedConversationDetail(null)
      transcript.setMessages([])
    },
    [abortChat, transcript],
  )

  const fetchConversationDetail = useCallback(
    async (dialogId: string, id: string) => {
      resetConversation(id)
      const isCurrent = captureSession()
      setIsLoadingConversation(true)
      try {
        const detail: ConversationDetail = await queryClient.fetchQuery({
          queryKey: [
            ...chatKeys.conversationDetail(id),
            'explore',
            historyScope,
            identityGeneration.current,
          ],
          queryFn: () => conversationAPI.getConversationDetail(dialogId, id),
          staleTime: 0,
        })
        if (!isCurrent() || (detail.id && detail.id !== id)) return
        setSelectedConversationDetail({ ...detail, id })
        const identities = historyModelIdentities(detail.messages ?? [])
        const turns = storedTurns(detail.messages ?? [])
        const references = alignHistoryReferences(
          detail.messages ?? [],
          detail.reference,
        )
        transcript.setMessages(
          (detail.messages ?? []).map((message, index) => ({
            modelIdentity: identities[index],
            role: message.role === 'user' ? 'user' : 'assistant',
            content: message.content ?? '',
            id: message.id,
            turn: turns[index],
            references: message.reference?.chunks ?? references[index] ?? [],
            files: Array.isArray(message.files) ? message.files : [],
          })),
        )
      } catch {
        // A failed or stale history read must never clear another session.
        if (isCurrent()) setSelectedConversationDetail(null)
      } finally {
        if (isCurrent()) setIsLoadingConversation(false)
      }
    },
    [captureSession, historyScope, queryClient, resetConversation, transcript],
  )

  useEffect(() => {
    const unsubscribe = useAuthStore.subscribe((current, previous) => {
      if (
        current.token !== previous.token ||
        current.user?.id !== previous.user?.id ||
        current.user?.tenant_id !== previous.user?.tenant_id ||
        current.tenant?.id !== previous.tenant?.id
      ) {
        identityGeneration.current++
        resetConversation()
      }
    })
    return () => {
      unsubscribe()
      invalidateSession()
      transcript.dispose()
    }
  }, [invalidateSession, resetConversation, transcript])

  return {
    transcript,
    selectedConversationDetail,
    setSelectedConversationDetail,
    activeConversationKey,
    setActiveConversationKey,
    isStreaming,
    setIsStreaming,
    isLoadingConversation,
    captureSession,
    resetConversation,
    fetchConversationDetail,
    createController,
    abortChat,
    beginRun,
  }
}

export type ExploreConversation = ReturnType<typeof useExploreConversation>
