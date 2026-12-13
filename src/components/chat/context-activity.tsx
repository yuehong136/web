import { BookOpen, ChevronRight, Wrench } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { AgentTimelineNode, RunPhase } from '@/lib/streaming'
import { useTypedTranslation } from '@/locales/use-typed-translation'
import { cn } from '@/lib/utils'
import { useContextCardDismiss } from '@/components/patterns/chat/context-card'
import { getToolStepStatus } from './run-timeline'

/** Only this message's actual calls and parsed citations. Never summarize server
 * selections, tool arguments or outputs as observed actions. */
export function ContextActivity({
  hits,
  cited,
  steps,
  phase,
  onInspect,
}: {
  hits: number
  cited: number
  steps: AgentTimelineNode[]
  phase?: RunPhase
  onInspect: () => void
}) {
  const { t } = useTranslation()
  const { t: label } = useTypedTranslation('chat.aiWorkspace')
  const dismiss = useContextCardDismiss()
  const calls = steps.filter(
    (node) => node.kind === 'tool' || node.kind === 'mcp',
  )
  if (!hits && !calls.length) return null
  return (
    <section
      aria-label={label('observed')}
      data-context-activity
      className="mt-space-xs space-y-space-xs border-t border-line-subtle pt-space-sm"
    >
      <h3 className="px-space-sm text-xs font-medium text-fg-muted">
        {label('observed')}
      </h3>
      {hits > 0 && (
        <button
          type="button"
          className="flex min-h-9 w-full items-center gap-space-sm rounded-radius-md px-space-sm text-start text-sm text-accent-fg focus-ring hover:bg-accent-soft"
          onClick={() => {
            dismiss()
            onInspect()
          }}
        >
          <BookOpen aria-hidden className="size-icon-sm shrink-0" />
          <span className="min-w-0 flex-1">
            {cited
              ? t('chat.thread.retrievedCited', { count: hits, cited })
              : t('chat.thread.retrieved', { count: hits }) +
                ' · ' +
                label('notCited')}
          </span>
          <ChevronRight aria-hidden className="size-icon-sm shrink-0" />
        </button>
      )}
      {calls.map((call) => {
        const status = getToolStepStatus(call, phase ?? 'interrupted')
        return (
          <div
            key={call.id}
            className="flex min-h-8 items-center gap-space-sm px-space-sm"
          >
            <Wrench
              aria-hidden
              className="size-icon-sm shrink-0 text-fg-muted"
            />
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              {call.metadata?.toolName || call.title}
            </span>
            <span
              className={cn(
                'shrink-0 text-xs text-fg-muted',
                status === 'error' && 'text-danger-fg',
                status === 'success' && 'text-success-fg',
                status === 'unconfirmed' && 'text-warning-fg',
              )}
            >
              {t(`chat.runTimeline.status.${status}`)}
            </span>
          </div>
        )
      })}
    </section>
  )
}
