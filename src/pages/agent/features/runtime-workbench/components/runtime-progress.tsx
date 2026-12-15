import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Square } from 'lucide-react'
import { StatusDot } from '@/components/patterns/status-dot'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  RUNTIME_STATUS_LABEL,
  RUNTIME_STATUS_TONE,
} from '../../../components/runtime-status'
import { activeRuntimeToolCall } from '../runtime-tool-calls'
import {
  buildRuntimeThoughtChainNodes,
  resolveRuntimeThoughtNodeName,
} from '../thought-chain-utils'
import {
  RuntimeToolCallTime,
  runtimeToolCallLabel,
} from './runtime-tool-call-rows'
import {
  AgentRuntimeStatus,
  RuntimeWorkbenchView,
  type AgentRuntimeController,
} from '../types'

interface RuntimeProgressProps {
  controller: AgentRuntimeController
  view: RuntimeWorkbenchView
  onNavigate: (view: RuntimeWorkbenchView) => void
  onEditMessage?: () => void
}

/** What this run has actually reported, with an explicit path back to the work. */
export function RuntimeProgress({
  controller,
  view,
  onNavigate,
  onEditMessage,
}: RuntimeProgressProps) {
  const { t } = useTranslation()
  const { status, loading, logEvents, lastError, isTaskMode } = controller
  const steps = useMemo(
    () => buildRuntimeThoughtChainNodes(logEvents, loading),
    [logEvents, loading],
  )
  const talking = view === RuntimeWorkbenchView.CONVERSATION
  const logs = view === RuntimeWorkbenchView.LOG
  const history = logs && controller.viewingSessionId
  const showResponse = () => onNavigate(RuntimeWorkbenchView.CONVERSATION)
  const reviewInputs = () => onNavigate(RuntimeWorkbenchView.RUN)

  if (history) {
    return (
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-space-xs border-b border-line-subtle bg-sunken px-space-md py-space-xs">
        <span className="text-xs text-fg-muted">
          {t('agent.runtimePanel.progress.history')}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            if (controller.hasMessages || !isTaskMode) showResponse()
            else reviewInputs()
          }}
        >
          {t('agent.runtimePanel.progress.openLatest')}
        </Button>
      </div>
    )
  }

  if (status === AgentRuntimeStatus.IDLE) return null

  const failed = steps.find((step) => step.status === 'error')
  const atWork = steps.filter((step) => step.status === 'loading')
  // The tool being waited on, and for how long. An Agent whose answer a later
  // step writes out is still at work with it, so its call is looked for in
  // every running step and its step is the one named.
  const tool = failed
    ? undefined
    : activeRuntimeToolCall(atWork.flatMap((step) => step.tools))
  const active =
    (tool && atWork.find((step) => step.tools.includes(tool))) ?? atWork.at(-1)
  const description =
    failed && failed.eventName !== 'error'
      ? t('agent.runtimePanel.progress.stepFailed', {
          name: resolveRuntimeThoughtNodeName(failed, t),
        })
      : active
        ? resolveRuntimeThoughtNodeName(active, t)
        : steps.length
          ? t('agent.runtimePanel.progress.stepCount', { count: steps.length })
          : undefined
  const canReview = steps.length > 0 && !logs
  const recoverable =
    status === AgentRuntimeStatus.ERROR ||
    status === AgentRuntimeStatus.INTERRUPTED ||
    status === AgentRuntimeStatus.STOPPED
  // While the chat composer is visible it already owns the Stop action.
  const latest = talking ? controller.rows.getMessages().at(-1) : undefined
  const needsStop =
    loading &&
    (!talking || isTaskMode || Boolean(latest?.awaitingInputs?.length))

  return (
    <div
      className="shrink-0 border-b border-line-subtle bg-sunken px-space-md py-space-xs"
      data-run-status={status}
    >
      <div className="flex min-h-[var(--control-height-sm)] flex-wrap items-center gap-x-space-sm gap-y-space-2xs">
        <output className="inline-flex max-w-full min-w-0 flex-wrap items-center gap-x-space-sm gap-y-space-2xs">
          <StatusDot
            tone={RUNTIME_STATUS_TONE[status]}
            label={t(RUNTIME_STATUS_LABEL[status])}
          />
          {description && (
            <span className="min-w-0 text-xs wrap-anywhere text-fg-muted">
              {description}
            </span>
          )}
          {tool && (
            <span
              className="inline-flex min-w-0 items-baseline gap-space-2xs text-xs text-fg-muted"
              data-active-tool-call
            >
              <span className="text-shimmer">
                {runtimeToolCallLabel(tool, t)}
              </span>
              <RuntimeToolCallTime call={tool} />
            </span>
          )}
        </output>
        <div className="ml-auto flex flex-wrap items-center gap-space-2xs">
          {canReview && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-xs"
              onClick={() => onNavigate(RuntimeWorkbenchView.LOG)}
            >
              {t('agent.runtimePanel.progress.reviewSteps')}
            </Button>
          )}
          {needsStop && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={controller.handleStop}
            >
              <Square aria-hidden className="size-3" />
              {t('agent.runtimePanel.workbench.stop')}
            </Button>
          )}
          {!talking && controller.hasMessages && !loading && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-xs"
              onClick={showResponse}
            >
              {status === AgentRuntimeStatus.WAITING_INPUT
                ? t('agent.runtimePanel.progress.respond')
                : t('agent.runtimePanel.progress.openAnswer')}
            </Button>
          )}
          {recoverable && talking && onEditMessage && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-xs"
              onClick={onEditMessage}
            >
              {t('agent.runtimePanel.progress.editMessage')}
            </Button>
          )}
          {recoverable && isTaskMode && view !== RuntimeWorkbenchView.RUN && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-xs"
              onClick={reviewInputs}
            >
              {t('agent.runtimePanel.progress.editInputs')}
            </Button>
          )}
        </div>
      </div>
      {lastError && latest?.error !== lastError && (
        <p
          className={cn(
            'max-h-20 overflow-auto pb-space-xs text-xs break-words',
            status === AgentRuntimeStatus.ERROR
              ? 'text-danger-fg'
              : 'text-fg-muted',
          )}
        >
          {status === AgentRuntimeStatus.INTERRUPTED
            ? t('agent.runtimePanel.progress.unconfirmed')
            : lastError}
        </p>
      )}
    </div>
  )
}
