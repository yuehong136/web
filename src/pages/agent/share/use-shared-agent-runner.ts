import { clearRuntimeAwaitingInputs } from '../features/runtime-workbench/wait-messages'
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { agentAPI } from '@/api/agent'
import { agentRunErrorKey } from '../runtime-errors'
import { consumeRuntimeRun } from '../features/runtime-workbench/runtime-stream'
import { AgentRuntimeStatus } from '../features/runtime-workbench/types'
import type { NormalizedRuntimeEvent } from '../features/runtime-workbench/utils'
import { createRuntimeEventReducer } from '../features/runtime-workbench/runtime-events'
import {
  useRuntimeMessageCount,
  useRuntimeTranscript,
} from '../features/runtime-workbench/runtime-transcript'
import { buildA2UIActionInput, type AgentXCardActionPayload } from '../x-card'
import type { BeginQuery } from '../types'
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
  const [status, setStatus] = useState(AgentRuntimeStatus.IDLE)
  const isRunning = status === AgentRuntimeStatus.RUNNING
  const [lastError, setLastError] = useState<string>()
  const activeRun = useRef<{
    controller: AbortController
    assistantId: string
  } | null>(null)
  // Read when a run starts, so a page that builds this inline keeps one runner.
  const buildInputsRef = useRef(buildInputs)
  useLayoutEffect(() => {
    buildInputsRef.current = buildInputs
  })

  const [previousScope, setPreviousScope] = useState(scope)
  if (previousScope !== scope) {
    setPreviousScope(scope)
    setSessionId(null)
    setStatus(AgentRuntimeStatus.IDLE)
    setLastError(undefined)
  }
  useLayoutEffect(() => {
    return () => {
      activeRun.current?.controller.abort()
      activeRun.current = null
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
    (assistantId: string, event: NormalizedRuntimeEvent) => {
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
      return Boolean(step.failure)
    },
    [events, t, transcript],
  )

  const submit = useCallback(
    async ({
      query,
      values,
      files = [],
      userMessage,
      answers,
      inputPayload,
      a2ui,
      metadata,
    }: {
      query?: string
      values: ShareFormValues
      files?: unknown[]
      userMessage?: string
      answers?: BeginQuery[]
      inputPayload?: Record<string, unknown>
      a2ui?: Array<Record<string, unknown>>
      metadata?: Record<string, unknown>
    }) => {
      if (!agentId || !betaToken || isRunning || activeRun.current) {
        return
      }

      const content = userMessage ?? query ?? ''
      // A form may be sent without a single answer; that is one too.
      if (content || files.length > 0 || answers) {
        transcript.setMessages((previous) => [
          ...previous,
          {
            id: createMessageId('user'),
            role: 'user',
            content,
            answers,
            files: files as ShareRuntimeMessage['files'],
          },
        ])
      }

      const assistantId = appendAssistantPlaceholder()
      const abortController = new AbortController()
      activeRun.current = { controller: abortController, assistantId }
      setStatus(AgentRuntimeStatus.RUNNING)
      setLastError(undefined)
      const isActive = () =>
        activeRun.current?.controller === abortController &&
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
        const outcome = await consumeRuntimeRun(response, {
          isActive,
          sessionId,
          signal: abortController.signal,
          onEvent: (event) => handleRuntimeEvent(assistantId, event),
        })
        if (!isActive()) return
        const unconfirmed =
          outcome === AgentRuntimeStatus.INTERRUPTED
            ? t('agent.runtimePanel.progress.unconfirmed')
            : undefined
        if (unconfirmed) setLastError(unconfirmed)
        setStatus(outcome)
        transcript.updateMessage(assistantId, (message) => ({
          ...message,
          ...(unconfirmed && { error: unconfirmed, interrupted: true }),
          // Local Stop releases the active run before aborting; only a
          // confirmed server cancellation reaches this branch.
          ...(outcome === AgentRuntimeStatus.STOPPED && {
            serverCancelled: true,
          }),
          isStreaming: false,
        }))
      } catch (error) {
        if (!isActive()) return
        const errorMessage = t(agentRunErrorKey(error))
        setStatus(AgentRuntimeStatus.ERROR)
        setLastError(errorMessage)
        transcript.updateMessage(assistantId, (message) => ({
          ...message,
          error: errorMessage,
          isStreaming: false,
        }))
      } finally {
        if (activeRun.current?.controller === abortController)
          activeRun.current = null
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
    const run = activeRun.current
    if (!run) return
    // Release ownership before cancelling so a late read cannot settle the
    // next turn or replace the partial answer with a network error.
    activeRun.current = null
    run.controller.abort()
    setStatus(AgentRuntimeStatus.STOPPED)
    const notice = t('agent.runtime.runStopped')
    setLastError(notice)
    transcript.updateMessage(run.assistantId, (message) => ({
      ...message,
      isStreaming: false,
      locallyStopped: true,
      error: notice,
    }))
  }, [t, transcript])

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
    activeRun.current?.controller.abort()
    activeRun.current = null
    events.reset()
    transcript.setMessages([])
    setSessionId(null)
    setLastError(undefined)
    setStatus(AgentRuntimeStatus.IDLE)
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
      status,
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
      status,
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
