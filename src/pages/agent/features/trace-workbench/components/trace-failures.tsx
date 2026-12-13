/**
 * Failure row adapted from shadcn/ui's Base Stack Trace example (MIT).
 * https://ui.shadcn.com/docs/ai-elements/base/stack-trace
 */
import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, TerminalIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from '@/components/ui/trace'
import type { TraceRunViewModel } from '@/pages/agent/adapters/trace'
import { traceAdvice } from '@/pages/agent/adapters/trace-diagnostics'
import { flattenTraceSpans } from '../hooks/use-trace-workbench'
import { StackTrace } from './trace-stack'
import './trace-failures.css'
import { TraceNodeLocator } from './trace-node-locator'

interface TraceFailuresProps {
  viewModel: TraceRunViewModel
  selectedSpanId?: string
  onSelect?: (id: string) => void
  onInspect?: (id: string) => void
}

/** Keep the execution path chronological. Navigate failures independently. */
export function TraceFailures({
  viewModel,
  selectedSpanId,
  onSelect,
  onInspect,
}: TraceFailuresProps) {
  const { t } = useTranslation()
  const [localId, setLocalId] = useState<string>()
  const spans = useMemo(
    () => flattenTraceSpans(viewModel.spans),
    [viewModel.spans],
  )
  const failures = useMemo(() => {
    // The stream can repeat a node's error verbatim on workflow_finished.
    // Keep that event in the timeline without offering it as a second stop.
    const reported = new Set<string>()
    return spans.filter((span) => {
      if (span.status !== 'error') return false
      if (!span.error) return true
      if (span.componentId) reported.add(span.error)
      return !(
        !span.componentId &&
        span.id.startsWith('runtime:') &&
        span.name === 'workflow_finished' &&
        reported.has(span.error)
      )
    })
  }, [spans])
  const position = Math.max(
    0,
    failures.findIndex((span) => span.id === (selectedSpanId ?? localId)),
  )
  const span = failures[position]
  if (!span) return null
  const count = failures.length
  const select = (step: number) => {
    const target = failures[(position + step + count) % count]
    if (target) (onSelect ?? setLocalId)(target.id)
  }
  const owner =
    span.kind === 'tool' && span.parentId && span.confidence === 'derived'
      ? spans.find((parent) => parent.id === span.parentId)
      : span
  const target = owner?.componentId
    ? { id: owner.componentId, type: owner.componentType, name: owner.name }
    : undefined
  const diagnostic = span.diagnostic
  const reason = traceAdvice(span)
  const fallback = !span.componentId && span.id.startsWith('runtime:')
  const title = fallback ? t('agent.traceWorkbench.diagnostic.run') : span.name

  return (
    <TraceCollapsible
      defaultOpen
      data-trace-failures=""
      className="rounded-radius-lg border border-danger-line px-space-base py-space-sm"
    >
      <div className="flex items-center gap-space-xs">
        <TraceCollapsibleTrigger className="min-h-9 min-w-0 flex-1 justify-start">
          <TraceLine status="error" className="min-w-0">
            <TraceIcon>
              <TerminalIcon />
            </TraceIcon>
            <TraceTitle
              className="font-semibold"
              title={title}
              aria-live="polite"
            >
              {t('agent.traceWorkbench.diagnostic.failedAt', { name: title })}
            </TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        {count > 1 && (
          <div className="flex shrink-0 items-center gap-space-2xs text-fg-muted">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="size-8 pointer-coarse:size-9"
              aria-label={t('agent.traceWorkbench.diagnostic.previous')}
              onClick={() => select(-1)}
            >
              <ChevronLeft aria-hidden />
            </Button>
            <span aria-live="polite" className="text-xs tabular-nums">
              {position + 1} / {count}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="size-8 pointer-coarse:size-9"
              aria-label={t('agent.traceWorkbench.diagnostic.next')}
              onClick={() => select(1)}
            >
              <ChevronRight aria-hidden />
            </Button>
          </div>
        )}
      </div>
      <TraceCollapsibleContent className="ms-0 mt-space-xs flex flex-col gap-space-sm border-0 px-0 text-sm">
        <p className="text-sm leading-relaxed text-fg">
          {diagnostic?.type && (
            <code className="me-space-sm text-xs font-semibold text-danger-fg">
              {diagnostic.type}
            </code>
          )}
          {t(`agent.traceWorkbench.diagnostic.advice.${reason}`)}
        </p>
        {diagnostic && <StackTrace key={span.id} {...diagnostic} />}
        <div className="agent-trace-actions flex flex-wrap items-center gap-space-sm">
          <TraceNodeLocator
            key={span.id}
            canvasId={viewModel.canvasId}
            target={target}
          />
          {onInspect && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-xs text-fg-muted"
              onClick={() => onInspect(span.id)}
            >
              {t('agent.traceWorkbench.diagnostic.details')}
              <ChevronRight aria-hidden />
            </Button>
          )}
        </div>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  )
}
