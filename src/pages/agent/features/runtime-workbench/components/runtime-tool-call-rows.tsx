import { useEffect, useState } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import {
  CircleAlert,
  CircleCheck,
  CircleHelp,
  LoaderCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Operator } from '../../../constant'
import { isQueritSearch, type RuntimeToolCall } from '../runtime-tool-calls'

type Status = RuntimeToolCall['status']

const LABEL_KEY = {
  running: 'agent.runtimePanel.toolCall.running',
  completed: 'agent.runtimePanel.toolCall.completed',
  failed: 'agent.runtimePanel.toolCall.failed',
  abort: 'agent.runtimePanel.toolCall.unconfirmed',
} as const satisfies Record<Status, string>

// Image generation is the long wait a reader most needs named in plain words.
const IMAGE_LABEL_KEY = {
  running: 'agent.runtimePanel.toolCall.imageRunning',
  completed: 'agent.runtimePanel.toolCall.imageCompleted',
  failed: 'agent.runtimePanel.toolCall.imageFailed',
  abort: 'agent.runtimePanel.toolCall.imageUnconfirmed',
} as const satisfies Record<Status, string>

const STATUS_ICON = {
  running: LoaderCircle,
  completed: CircleCheck,
  failed: CircleAlert,
  abort: CircleHelp,
} as const satisfies Record<Status, typeof LoaderCircle>

export const isImageToolCall = (call: RuntimeToolCall) =>
  call.toolType === Operator.ImageGeneration ||
  call.expectedOutput?.type === 'image'

export const isRefusedToolCall = (call: RuntimeToolCall) =>
  call.errorCode === 'moderation_blocked'

/** The tool as the Agent's builder named it for the model, without its index. */
export const runtimeToolCallName = (call: RuntimeToolCall) =>
  isQueritSearch(call.tool, call.toolType)
    ? 'Querit'
    : call.tool.replace(/_\d+$/, '') || call.toolType || call.callId

/** One line for a call: present tense while it runs, past tense once it ended. */
export function runtimeToolCallLabel(call: RuntimeToolCall, t: TFunction) {
  if (isImageToolCall(call))
    return t(
      isRefusedToolCall(call)
        ? 'agent.runtimePanel.toolCall.imageRefused'
        : IMAGE_LABEL_KEY[call.status],
    )
  if (isQueritSearch(call.tool, call.toolType)) {
    return call.status === 'running'
      ? t('flow.logTimeline.queritSearch')
      : t(LABEL_KEY[call.status], { name: t('flow.queritSearch') })
  }
  return t(LABEL_KEY[call.status], { name: runtimeToolCallName(call) })
}

/**
 * Whole seconds since `since`, counted by this client while `active`. No
 * provider reports how far along a call is, so the time already waited is the
 * one honest measure of progress.
 */
export function useElapsedSeconds(since: number | undefined, active: boolean) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!active || since === undefined) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [active, since])
  if (!active || since === undefined) return undefined
  return Math.max(0, Math.floor((now - since) / 1000))
}

/** How long a call has been running, or how long it took. */
export function RuntimeToolCallTime({ call }: { call: RuntimeToolCall }) {
  const running = call.status === 'running'
  const seconds = useElapsedSeconds(call.startedAt, running)
  const value = running
    ? seconds
    : call.durationMs === undefined
      ? undefined
      : Number((call.durationMs / 1000).toFixed(1))
  if (value === undefined) return null
  return (
    <span className="shrink-0 text-fg-subtle tabular-nums">{`${value}s`}</span>
  )
}

/** The tools a step called, one line each, under the step that called them. */
export function RuntimeToolCallRows({ calls }: { calls: RuntimeToolCall[] }) {
  const { t } = useTranslation()
  if (!calls.length) return null
  return (
    <ul className="space-y-space-2xs" data-tool-calls>
      {calls.map((call) => {
        const Icon = STATUS_ICON[call.status]
        return (
          <li
            key={call.callId}
            data-tool-call-status={call.status}
            className="flex min-w-0 items-center gap-space-xs text-xs text-fg-muted"
          >
            <Icon
              aria-hidden
              className={cn(
                'size-3 shrink-0',
                call.status === 'running' &&
                  'animate-spin motion-reduce:animate-none',
                call.status === 'completed' && 'text-success-fg',
                call.status === 'failed' && 'text-danger-fg',
                call.status === 'abort' && 'text-warning-fg',
              )}
            />
            <span
              className={cn(
                'min-w-0 truncate',
                call.status === 'running' && 'text-shimmer',
              )}
            >
              {runtimeToolCallLabel(call, t)}
            </span>
            <RuntimeToolCallTime call={call} />
          </li>
        )
      })}
    </ul>
  )
}
