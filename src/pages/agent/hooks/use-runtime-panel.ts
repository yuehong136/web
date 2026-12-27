import { useCallback, useState } from 'react'
import { AgentDialogueMode, BeginId } from '../constant'
import {
  AgentRuntimeStatus,
  RuntimeWorkbenchView,
  type RuntimeWorkbenchSummary,
} from '../features/runtime-workbench/types'
import {
  PipelineWorkbenchView,
  type PipelineWorkbenchSummary,
} from '../features/pipeline-workbench/types'
import useGraphStore from '../store'

export type EditorMode = 'agent' | 'pipeline'
export type RunSummary = RuntimeWorkbenchSummary | PipelineWorkbenchSummary

export const isPipelineSummary = (
  summary: RunSummary,
): summary is PipelineWorkbenchSummary => 'outputAvailable' in summary

const idleSummary = (mode: EditorMode): RunSummary => ({
  status: AgentRuntimeStatus.IDLE,
  messageCount: 0,
  hasLogs: false,
  ...(mode === 'pipeline'
    ? { currentView: PipelineWorkbenchView.RUN, outputAvailable: false }
    : { currentView: RuntimeWorkbenchView.RUN }),
})

const firstView = (mode: EditorMode): string =>
  mode === 'pipeline' ? PipelineWorkbenchView.RUN : RuntimeWorkbenchView.RUN

/** Whether the run panel is open, what it shows, and what the last run left. */
export function useRuntimePanel(mode: EditorMode) {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState(() => firstView(mode))
  const [summary, setSummary] = useState(() => idleSummary(mode))

  const [knownMode, setKnownMode] = useState(mode)
  if (mode !== knownMode) {
    setKnownMode(mode)
    setOpen(false)
    setView(firstView(mode))
    setSummary(idleSummary(mode))
  }

  const { status, hasLogs, messageCount } = summary
  /** Without a view, opens where the reader is most likely to go on. */
  const openRuntime = useCallback(
    (wanted?: string) => {
      let next = wanted || firstView(mode)
      if (!wanted && mode === 'agent') {
        const begin = useGraphStore.getState().getNode(BeginId)?.data.form
        // A conversational agent without setup is ready to receive its first
        // question. Reopening a run should also lead back to its answer.
        if (
          messageCount ||
          (begin &&
            (!begin.mode || begin.mode === AgentDialogueMode.Conversational) &&
            !Object.keys(begin.inputs ?? {}).length)
        )
          next = RuntimeWorkbenchView.CONVERSATION
      } else if (
        !wanted &&
        hasLogs &&
        (status === AgentRuntimeStatus.RUNNING ||
          status === AgentRuntimeStatus.PREPARING)
      )
        next = PipelineWorkbenchView.LOG

      setView(next)
      setOpen(true)
    },
    [hasLogs, messageCount, mode, status],
  )

  return { open, setOpen, view, setView, summary, setSummary, openRuntime }
}
