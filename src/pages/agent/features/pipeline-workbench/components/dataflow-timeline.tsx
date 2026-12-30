import { Flag } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { cn } from '@/lib/utils'
import type { AgentTraceItem } from '@/types/agent'
import OperatorIcon from '../../../operator-icon'
import { LucideIconMap } from '../../../operator-icon.constants'
import useGraphStore from '../../../store'
import { selectNodeContents } from '../../../utils/node-contents'
import { pipelineStepStatus } from '../utils'
import { ToolTimelineItem } from './tool-timeline-item'

interface DataflowTimelineProps {
  trace: AgentTraceItem[]
  loading: boolean
}

const STATUS_DOT_CLASS: Record<string, string> = {
  success: 'bg-success-fg',
  done: 'bg-success-fg',
  ok: 'bg-success-fg',
  // A step at work is the pipeline's AI moment: the tide, pulsing unless
  // motion is reduced.
  running: 'bg-ai-tide motion-safe:animate-pulse',
  pending: 'bg-ai-tide motion-safe:animate-pulse',
  fail: 'bg-danger-fg',
  failed: 'bg-danger-fg',
  error: 'bg-danger-fg',
  stopped: 'bg-warning-fg',
}

function resolveStatusClass(status: string, fallbackLoading: boolean) {
  const key = String(status || '').toLowerCase()
  if (STATUS_DOT_CLASS[key]) {
    return STATUS_DOT_CLASS[key]
  }
  return fallbackLoading ? 'bg-ai-tide motion-safe:animate-pulse' : 'bg-line'
}

function resolveBorderClass(status: string, fallbackLoading: boolean) {
  const key = String(status || '').toLowerCase()
  if (key === 'success' || key === 'done' || key === 'ok') {
    return 'border-success-fg bg-surface'
  }
  if (key === 'fail' || key === 'failed' || key === 'error') {
    return 'border-danger-fg bg-surface'
  }
  if (fallbackLoading || key === 'running' || key === 'pending') {
    return 'ai-glow bg-surface motion-safe:animate-pulse'
  }
  return 'border-line bg-sunken'
}

function isNestedTrace(item: AgentTraceItem) {
  return Boolean(item.component_id || item.component_name || item.tool_name)
}

// Imported graphs can use opaque IDs, and users can rename a step.
// Prefer the recorded type, then the graph label and known legacy names.
function traceOperator(item: AgentTraceItem, label?: string) {
  for (const key of [
    item.component_type,
    label,
    item.component_id?.split(':', 1)[0],
    item.component_name,
  ]) {
    if (typeof key === 'string' && Object.hasOwn(LucideIconMap, key.trim())) {
      return key.trim()
    }
  }
  return ''
}

export function DataflowTimeline({ trace, loading }: DataflowTimelineProps) {
  const { t } = useTranslation()
  const nodes = useGraphStore(selectNodeContents)
  const labels = useMemo(
    () => new Map(nodes.map(({ id, data }) => [id, data.label])),
    [nodes],
  )
  if (!Array.isArray(trace) || trace.length === 0) {
    return (
      <div className="py-space-xl text-center text-sm text-fg-muted">
        {loading
          ? t('agent.pipelineRun.timeline.waiting')
          : t('agent.pipelineRun.timeline.empty')}
      </div>
    )
  }

  return (
    <div className="space-y-space-base">
      {trace.map((item, idx) => {
        const status = pipelineStepStatus(item)
        const inputs = item.inputs ?? {}
        const outputs = item.outputs ?? {}
        const traceRows = Array.isArray(item.trace)
          ? (item.trace as Array<Record<string, unknown>>)
          : []
        const latestTraceRow = traceRows[traceRows.length - 1]
        const progress =
          typeof latestTraceRow?.progress === 'number' &&
          latestTraceRow.progress >= 0
            ? Math.max(0, Math.min(100, latestTraceRow.progress * 100))
            : undefined
        const traceMessages = traceRows
          .filter(
            (row) =>
              item.component_id !== 'END' &&
              typeof row.message === 'string' &&
              row.message,
          )
          .slice(-5)
        const subTraces = Array.isArray(item.traces)
          ? item.traces.filter(isNestedTrace)
          : []
        const elapsed =
          typeof item.elapsed_time === 'number' && item.elapsed_time > 0
            ? `${item.elapsed_time.toFixed(3)}s`
            : typeof latestTraceRow?.elapsed_time === 'number' &&
                latestTraceRow.elapsed_time > 0
              ? `${latestTraceRow.elapsed_time.toFixed(3)}s`
              : ''

        return (
          <div
            key={`${item.component_id || idx}-${idx}`}
            className="relative pl-space-xl"
          >
            {idx < trace.length - 1 ? (
              <div className="absolute top-8 bottom-0 left-[11px] w-0.5 bg-accent-solid" />
            ) : null}

            <div className="absolute top-0 left-0 flex items-center justify-center">
              <div
                className={cn(
                  'flex size-6 items-center justify-center rounded-full border-2',
                  resolveBorderClass(status, loading),
                )}
              >
                {item.component_id === 'END' ? (
                  <Flag className="size-4" aria-hidden />
                ) : (
                  <OperatorIcon
                    className="size-4"
                    name={traceOperator(item, labels.get(item.component_id))}
                  />
                )}
              </div>
            </div>

            <div className="rounded-radius-md border border-line bg-surface">
              <Accordion type="single" collapsible className="px-space-sm">
                <AccordionItem
                  value={`${item.component_id || idx}-${idx}`}
                  className="border-none"
                >
                  <AccordionTrigger className="py-space-sm hover:no-underline">
                    <div className="flex min-w-0 flex-wrap items-center gap-space-sm">
                      <span className="font-medium break-all text-fg">
                        {item.component_name ||
                          item.component_id ||
                          t('agent.pipelineRun.timeline.node')}
                      </span>
                      {elapsed ? (
                        <span className="text-xs text-fg-muted">{elapsed}</span>
                      ) : null}
                      {typeof progress === 'number' ? (
                        <span className="text-xs text-fg-muted">
                          {progress.toFixed(2)}%
                        </span>
                      ) : null}
                      {status === 'error' || status === 'stopped' ? (
                        <span className="text-xs">
                          {t(
                            status === 'error'
                              ? 'agent.runtime.error'
                              : 'agent.runtime.stopped',
                          )}
                        </span>
                      ) : null}
                      <span
                        className={cn(
                          'size-2 rounded-full',
                          resolveStatusClass(status, loading),
                        )}
                      />
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-space-sm">
                      {typeof progress === 'number' ? (
                        <div>
                          <div className="mb-space-xs text-xs text-fg-muted">
                            {t('agent.pipelineRun.timeline.progress')}
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-radius-full bg-sunken">
                            <div
                              className="h-full rounded-radius-full bg-accent-solid"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>
                      ) : null}
                      <div>
                        <div className="mb-space-xs text-xs text-fg-muted">
                          {t('agent.runtime.input')}
                        </div>
                        <pre className="max-h-40 overflow-auto rounded-radius-sm bg-sunken p-space-sm text-xs">
                          {JSON.stringify(inputs, null, 2)}
                        </pre>
                      </div>
                      <div>
                        <div className="mb-space-xs text-xs text-fg-muted">
                          {t('agent.runtime.output')}
                        </div>
                        <pre className="max-h-40 overflow-auto rounded-radius-sm bg-sunken p-space-sm text-xs">
                          {JSON.stringify(outputs, null, 2)}
                        </pre>
                      </div>
                      {typeof item.message === 'string' && item.message ? (
                        <div>
                          <div className="mb-space-xs text-xs text-fg-muted">
                            {t('agent.runtime.messages')}
                          </div>
                          <pre className="max-h-40 overflow-auto rounded-radius-sm bg-sunken p-space-sm text-xs">
                            {item.message}
                          </pre>
                        </div>
                      ) : null}
                      {traceMessages.length > 0 ? (
                        <div>
                          <div className="mb-space-xs text-xs text-fg-muted">
                            {t('agent.pipelineRun.timeline.runMessages')}
                          </div>
                          <div className="space-y-space-xs">
                            {traceMessages.map((row, rowIdx) => (
                              <div
                                key={`${String(row.timestamp || rowIdx)}-${rowIdx}`}
                                className="rounded-radius-sm bg-sunken p-space-sm text-xs text-fg-muted"
                              >
                                <div>{String(row.message)}</div>
                                {typeof row.elapsed_time === 'number' ? (
                                  <div className="mt-space-xs text-fg-subtle">
                                    {/* i18n-ignore: seconds unit suffix */}
                                    {row.elapsed_time.toFixed(3)}s
                                  </div>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}
                      {subTraces.length > 0 ? (
                        <div className="space-y-space-xs">
                          <div className="text-xs text-fg-muted">
                            {t('agent.pipelineRun.timeline.subtasks')}
                          </div>
                          {subTraces.map((sub, subIdx) => (
                            <ToolTimelineItem
                              key={`${sub.component_id || 'sub'}-${subIdx}`}
                              item={sub}
                            />
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </div>
          </div>
        )
      })}
    </div>
  )
}
