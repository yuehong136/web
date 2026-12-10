import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { createRuntimeEventReducer } from '../../features/runtime-workbench/runtime-events'
import type { RuntimeTranscript } from '../../features/runtime-workbench/runtime-transcript'
import { AgentRuntimeStatus } from '../../features/runtime-workbench/types'
import { normalizeRuntimeEvent } from '../../features/runtime-workbench/utils'

/**
 * What a session page adds to the shared reading of a run's events: frames of
 * another session are refused, and a reader is shown a fixed failure text.
 */
export function useExploreRuntimeEvents({
  setCurrentMessageId,
  setLatestTaskId,
  setLastError,
  setStatus,
}: {
  setCurrentMessageId: (messageId: string | undefined) => void
  setLatestTaskId: (taskId: string | undefined) => void
  setLastError: (error: string | undefined) => void
  setStatus: (status: AgentRuntimeStatus) => void
}) {
  const { t } = useTranslation()
  const [events] = useState(createRuntimeEventReducer)

  const resetRuntimeEventState = useCallback(() => {
    events.reset()
    setCurrentMessageId(undefined)
    setLatestTaskId(undefined)
  }, [events, setCurrentMessageId, setLatestTaskId])

  const handleRuntimeEvent = useCallback(
    (
      thread: RuntimeTranscript,
      assistantId: string,
      rawEvent: unknown,
      sessionId: string,
    ) => {
      const event = normalizeRuntimeEvent(rawEvent)

      // Request ownership is checked by the caller, even for frames without IDs.
      if (event.sessionId && event.sessionId !== sessionId) return false
      if (
        !event.event &&
        !event.errorMessage &&
        !event.messageId &&
        !event.taskId
      )
        return undefined

      if (event.messageId) setCurrentMessageId(event.messageId)
      if (event.taskId) setLatestTaskId(event.taskId)

      const step = events.reduce(
        assistantId,
        event,
        t('agent.runtime.runFailed'),
      )
      if (step.failure) {
        setLastError(step.failure)
        setStatus(AgentRuntimeStatus.ERROR)
      }
      if (step.change)
        thread.updateMessage(assistantId, step.change, {
          defer: step.streamed,
        })
      return true
    },
    [events, setCurrentMessageId, setLastError, setLatestTaskId, setStatus, t],
  )

  return {
    handleRuntimeEvent,
    resetRuntimeEventState,
  }
}
