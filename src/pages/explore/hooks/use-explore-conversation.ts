import { readDocIds } from '@/lib/chat/document-scope'
import { storedTurns, type SessionTurn } from '@/lib/chat/session-turn'
import { alignHistoryReferences } from '@/pages/home/utils/chat-reference-helpers'
import { v4 as uuidv4 } from 'uuid'
import { useCallback, useEffect, useRef, useState } from 'react'
import { historyModelIdentities } from '@/lib/model-identity'
import { useQueryClient } from '@tanstack/react-query'
import {
  conversationAPI,
  type RetrievalDepth,
  type ThinkingMode,
} from '@/api/conversation'
import type { UploadedFileInfo } from '@/config/chat'
import { useChatAbortController } from '@/hooks/use-chat-abort-controller'
import { chatKeys } from '@/hooks/use-chat-request'
import {
  conversationFailure,
  type ConversationFailure,
} from '@/lib/chat/conversation-failure'
import { createMessageQueue } from '@/lib/chat/message-queue'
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
import { leaveConversation, withUnfinished } from '../unfinished-threads'

export interface ExploreMessage {
  /** Local snapshot for retries, never serialized inside history. */
  thinkingMode?: ThinkingMode
  retrievalDepth?: RetrievalDepth
  turn?: SessionTurn
  modelIdentity?: import('@/lib/model-identity').ModelIdentitySnapshot
  role: 'user' | 'assistant'
  content: string
  id?: string
  references?: ReferenceChunk[]
  thinking?: string
  thinkingComplete?: boolean
  files?: UploadedFileInfo[]
  /** On a question: the documents its answer was limited to. */
  docIds?: readonly string[]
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

/** One answer being written. */
interface ExploreRun {
  messageId: string
  phase: RunPhase
  projection: ExploreRunUpdate
  /** The thread it replaces, back in place unless the answer completes. */
  restore?: ExploreMessage[]
}

export interface ExploreRunOptions {
  /** The shown history replaces the stored one once the answer completes. */
  regenerate?: boolean
  restore?: ExploreMessage[]
  /** The question was changed, so the service still holds the one before. */
  edited?: boolean
}

/** How the last answer ended, for the queue and the notice about it. */
export interface ExploreRunEnd {
  phase: RunPhase
  /** The turns it was to replace are back. */
  restored: boolean
}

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
    doc_ids?: unknown
  }[]
}

/**
 * Own history, stream updates and queued messages for exactly one selected
 * conversation. The messages live in a transcript store, not in this hook's
 * state, so a streamed chunk renders the answer it belongs to and not the
 * page.
 */
export function useExploreConversation() {
  const queryClient = useQueryClient()
  const [transcript] = useState(createExploreTranscript)
  const [selectedConversationDetail, setSelectedConversationDetail] =
    useState<ConversationDetail | null>(null)
  const [activeConversationKey, setActiveConversationKey] = useState<string>()
  const [isStreaming, setIsStreaming] = useState(false)
  const [isLoadingConversation, setIsLoadingConversation] = useState(false)
  const [failure, setFailure] = useState<ConversationFailure | null>(null)
  /** The conversation on screen, once it is there. */
  const openId = useRef<string>(undefined)
  useEffect(() => {
    openId.current = selectedConversationDetail?.id
  }, [selectedConversationDetail])
  const generation = useRef(0)
  const [historyScope] = useState(() => uuidv4())
  const identityGeneration = useRef(0)
  const activeRun = useRef<ExploreRun | null>(null)
  const [ended, setEnded] = useState<ExploreRunEnd | null>(null)
  const [queue] = useState(createMessageQueue)
  /**
   * An edited question replaced a turn the service still holds. Until an
   * answer completes on it, every question sends the shown history along.
   */
  const branched = useRef(false)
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

  /**
   * Records how a run ended. What it was to replace comes back unless it
   * completed: the service changes its history only for a complete answer.
   */
  const settleRun = useCallback(
    ({ phase, restore }: ExploreRun) => {
      const restored = restore !== undefined && phase !== 'completed'
      if (restored) transcript.setMessages(restore)
      if (phase === 'completed') branched.current = false
      setEnded({ phase, restored })
      setIsStreaming(false)
    },
    [transcript],
  )

  const abortChat = useCallback(() => {
    const run = activeRun.current
    invalidateSession()
    setIsStreaming(false)
    if (!run) return
    const phase = transitionRunPhase(run.phase, 'locallyStopped')
    transcript.setMessages((previous) =>
      previous.map((message) =>
        message.role === 'assistant' && message.id === run.messageId
          ? { ...message, ...run.projection, runPhase: phase }
          : message,
      ),
    )
    settleRun({ ...run, phase })
  }, [invalidateSession, settleRun, transcript])

  const beginRun = useCallback(
    (messageId: string, options: ExploreRunOptions = {}) => {
      if (activeRun.current) return null
      generation.current++
      const run: ExploreRun = {
        messageId,
        phase: 'running',
        projection: {},
        restore: options.restore,
      }
      activeRun.current = run
      if (options.edited) branched.current = true
      const controller = createController()
      const isCurrent = captureSession()
      setIsStreaming(true)
      return {
        controller,
        isCurrent,
        /** The service takes the shown history in place of its own. */
        replacesHistory: Boolean(options.regenerate) || branched.current,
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
          settleRun(run)
        },
      }
    },
    [captureSession, createController, settleRun, transcript],
  )

  /** Keeps the turns only this page has. A running answer ends as stopped. */
  const leave = useCallback(() => {
    abortChat()
    if (openId.current)
      leaveConversation(openId.current, transcript.getMessages())
    openId.current = undefined
  }, [abortChat, transcript])

  const clear = useCallback(
    (id?: string) => {
      abortChat()
      openId.current = undefined
      setEnded(null)
      queue.clear()
      branched.current = false
      setIsLoadingConversation(false)
      setFailure(null)
      setActiveConversationKey(id)
      setSelectedConversationDetail(null)
      transcript.setMessages([])
    },
    [abortChat, queue, transcript],
  )

  const resetConversation = useCallback(
    (id?: string) => {
      leave()
      clear(id)
    },
    [leave, clear],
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
          // The page says at once what is wrong and offers to try again.
          retry: false,
        })
        if (!isCurrent()) return
        if (detail.id && detail.id !== id) throw new Error('Another session')
        setSelectedConversationDetail({ ...detail, id })
        const identities = historyModelIdentities(detail.messages ?? [])
        const turns = storedTurns(detail.messages ?? [])
        const references = alignHistoryReferences(
          detail.messages ?? [],
          detail.reference,
        )
        const saved = (detail.messages ?? []).map(
          (message, index): ExploreMessage => ({
            modelIdentity: identities[index],
            role: message.role === 'user' ? 'user' : 'assistant',
            content: typeof message.content === 'string' ? message.content : '',
            id: message.id,
            turn: turns[index],
            references: references[index] ?? [],
            files: Array.isArray(message.files) ? message.files : [],
            docIds: readDocIds(message.doc_ids),
          }),
        )
        transcript.setMessages(withUnfinished(id, saved))
      } catch (error) {
        // A failed or stale history read must never clear another session.
        if (isCurrent()) setFailure(conversationFailure(error))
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
        // Nothing is kept: it is not for the identity that comes.
        clear()
      }
    })
    return () => {
      unsubscribe()
      leave()
      transcript.dispose()
    }
  }, [clear, leave, transcript])

  return {
    transcript,
    selectedConversationDetail,
    setSelectedConversationDetail,
    activeConversationKey,
    setActiveConversationKey,
    isStreaming,
    setIsStreaming,
    ended,
    queue,
    isLoadingConversation,
    failure,
    captureSession,
    resetConversation,
    fetchConversationDetail,
    createController,
    abortChat,
    beginRun,
  }
}

export type ExploreConversation = ReturnType<typeof useExploreConversation>
