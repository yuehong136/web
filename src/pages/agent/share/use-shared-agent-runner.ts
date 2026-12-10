import { clearRuntimeAwaitingInputs } from '../features/runtime-workbench/wait-messages'
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { agentAPI } from '@/api/agent'
import { agentRunErrorKey } from '../runtime-errors'
import { consumeRuntimeStream } from '../features/runtime-workbench/runtime-stream'
import { normalizeRuntimeEvent } from '../features/runtime-workbench/utils'
import { createRuntimeEventReducer } from '../features/runtime-workbench/runtime-events'
import {
  useRuntimeMessageCount,
  useRuntimeTranscript,
} from '../features/runtime-workbench/runtime-transcript'
import { buildA2UIActionInput, type AgentXCardActionPayload } from '../x-card'
import type { ShareRuntimeMessage } from './types'
import type { ShareFormValues } from './utils'

interface UseSharedAgentRunnerOptions {
  agentId: string
  betaToken: string
  release?: boolean
  userId?: string
  buildInputs: (values: ShareFormValues) => Record<string, unknown>
}

const createMessageId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

export function useSharedAgentRunner({
  agentId,
  betaToken,
  release,
  userId,
  buildInputs,
}: UseSharedAgentRunnerOptions) {
  const { t } = useTranslation()
  const scope = JSON.stringify([agentId, betaToken, release, userId])
  // Messages live outside React state: a streamed chunk renders its own row
  // and leaves the page and its composer alone. Another link starts empty.
  const transcript = useRuntimeTranscript(scope)
  const hasMessages = useRuntimeMessageCount(transcript.rows) > 0
  const [events] = useState(createRuntimeEventReducer)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [isRunning, setIsRunning] = useState(false)
  const [lastError, setLastError] = useState<string>()
  const abortControllerRef = useRef<AbortController | null>(null)
  // Read when a run starts, so a page that builds this inline keeps one runner.
  const buildInputsRef = useRef(buildInputs)
  useLayoutEffect(() => {
    buildInputsRef.current = buildInputs
  })

  const [previousScope, setPreviousScope] = useState(scope)
  if (previousScope !== scope) {
    setPreviousScope(scope)
    setSessionId(null)
    setIsRunning(false)
    setLastError(undefined)
  }
  useLayoutEffect(() => {
    return () => {
      abortControllerRef.current?.abort()
      abortControllerRef.current = null
      events.reset()
    }
  }, [events, scope])

  const appendAssistantPlaceholder = useCallback(() => {
    const assistantId = createMessageId('assistant')
    transcript.setMessages((previous) => [
      ...previous,
      {
        id: assistantId,
        role: 'assistant',
        content: '',
        thinking: '',
        isStreaming: true,
      },
    ])

    return assistantId
  }, [transcript])

  const handleRuntimeEvent = useCallback(
    (assistantId: string, raw: unknown) => {
      const event = normalizeRuntimeEvent(raw)
      if (event.sessionId) setSessionId(event.sessionId)

      // A reader of a shared run is never shown the backend's own error text.
      const step = events.reduce(
        assistantId,
        event,
        t('agent.runtime.runFailed'),
      )
      if (step.failure) setLastError(step.failure)
      if (step.change)
        transcript.updateMessage(assistantId, step.change, {
          defer: step.streamed,
        })
    },
    [events, t, transcript],
  )

  const submit = useCallback(
    async ({
      query,
      values,
      files = [],
      userMessage,
      inputPayload,
      a2ui,
      metadata,
    }: {
      query?: string
      values: ShareFormValues
      files?: unknown[]
      userMessage?: string
      inputPayload?: Record<string, unknown>
      a2ui?: Array<Record<string, unknown>>
      metadata?: Record<string, unknown>
    }) => {
      if (!agentId || !betaToken || isRunning || abortControllerRef.current) {
        return
      }

      const content = userMessage ?? query ?? ''
      if (content || files.length > 0) {
        transcript.setMessages((previous) => [
          ...previous,
          {
            id: createMessageId('user'),
            role: 'user',
            content,
            files: files as ShareRuntimeMessage['files'],
          },
        ])
      }

      const assistantId = appendAssistantPlaceholder()
      const abortController = new AbortController()
      abortControllerRef.current = abortController
      setIsRunning(true)
      setLastError(undefined)
      const isActive = () =>
        abortControllerRef.current === abortController &&
        !abortController.signal.aborted

      try {
        const response = await agentAPI.runExternalAgent(
          {
            id: agentId,
            betaToken,
            query,
            inputs: inputPayload || buildInputsRef.current(values),
            a2ui,
            metadata,
            files,
            session_id: sessionId,
            mode: release ? 'published' : 'draft',
            user_id: userId,
          },
          { signal: abortController.signal },
        )

        if (!isActive()) {
          await response.body?.cancel()
          return
        }
        // No signal here on purpose: the catch below relies on the AbortError
        // thrown by the fetch body stream to render the stopped state.
        await consumeRuntimeStream(response, (event) => {
          if (isActive()) handleRuntimeEvent(assistantId, event)
        })

        if (!isActive()) return
        transcript.updateMessage(assistantId, (message) => ({
          ...message,
          isStreaming: false,
        }))
      } catch (error) {
        if (abortControllerRef.current !== abortController) return
        const isAbortError =
          error instanceof DOMException && error.name === 'AbortError'
        const errorMessage = isAbortError
          ? t('agent.runtime.runStopped')
          : t(agentRunErrorKey(error))

        setLastError(errorMessage)
        transcript.updateMessage(assistantId, (message) => ({
          ...message,
          content: message.content,
          error: errorMessage,
          isStreaming: false,
        }))
      } finally {
        if (abortControllerRef.current === abortController) {
          setIsRunning(false)
          abortControllerRef.current = null
        }
      }
    },
    [
      agentId,
      appendAssistantPlaceholder,
      betaToken,
      handleRuntimeEvent,
      isRunning,
      release,
      sessionId,
      t,
      transcript,
      userId,
    ],
  )

  const stop = useCallback(() => {
    abortControllerRef.current?.abort()
  }, [])

  const submitXCardAction = useCallback(
    async (payload: AgentXCardActionPayload) => {
      const actionInput = buildA2UIActionInput(payload)

      await submit({
        query: actionInput.query,
        values: {} as ShareFormValues,
        userMessage: actionInput.query,
        inputPayload: {},
        a2ui: actionInput.a2ui,
        metadata: actionInput.metadata,
      })
    },
    [submit],
  )

  const clearAwaitingInputs = useCallback(
    (messageId: string) => {
      transcript.setMessages((previous) =>
        clearRuntimeAwaitingInputs(previous, messageId),
      )
    },
    [transcript],
  )

  const reset = useCallback(() => {
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    events.reset()
    transcript.setMessages([])
    setSessionId(null)
    setLastError(undefined)
    setIsRunning(false)
  }, [events, transcript])

  const appendAssistantMessage = useCallback(
    (content: string) => {
      if (!content.trim()) {
        return
      }

      transcript.setMessages((previous) => {
        const exists = previous.some(
          (message) =>
            message.role === 'assistant' && message.content === content,
        )
        if (exists) {
          return previous
        }

        return [
          ...previous,
          {
            id: createMessageId('prologue'),
            role: 'assistant',
            content,
            isStreaming: false,
          },
        ]
      })
    },
    [transcript],
  )

  return useMemo(
    () => ({
      /** The thread's rows; read through the transcript hooks. */
      rows: transcript.rows,
      hasMessages,
      isRunning,
      lastError,
      sessionId,
      appendAssistantMessage,
      clearAwaitingInputs,
      submit,
      submitXCardAction,
      stop,
      reset,
    }),
    [
      hasMessages,
      isRunning,
      lastError,
      appendAssistantMessage,
      clearAwaitingInputs,
      reset,
      sessionId,
      stop,
      submit,
      submitXCardAction,
      transcript.rows,
    ],
  )
}
