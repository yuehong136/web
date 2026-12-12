import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { createRuntimeEventReducer } from '../../features/runtime-workbench/runtime-events'
import type { RuntimeTranscript } from '../../features/runtime-workbench/runtime-transcript'
import { AgentRuntimeStatus } from '../../features/runtime-workbench/types'
import type { NormalizedRuntimeEvent } from '../../features/runtime-workbench/utils'

/**
 * Apply the current session's events with a localized failure message.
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
      event: NormalizedRuntimeEvent,
    ) => {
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
      return Boolean(step.failure)
    },
    [events, setCurrentMessageId, setLastError, setLatestTaskId, setStatus, t],
  )

  return {
    handleRuntimeEvent,
    resetRuntimeEventState,
  }
}
