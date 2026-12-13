import { ChevronDown, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge, badgeLook } from '@/components/ui/badge'
import { TraceSummaryStrip } from './trace-summary-strip'
import { formatTraceDuration } from '../utils'
import { Button } from '@/components/ui/button'
import type { TraceRunViewModel } from '@/pages/agent/adapters/trace'
import { TRACE_RUN_STATUS_LABEL_KEYS } from '../constants'

const STATUS_VARIANT_MAP: Record<
  TraceRunViewModel['status'],
  'secondary' | 'warning' | 'success' | 'destructive' | 'outline'
> = {
  running: 'warning',
  success: 'success',
  error: 'destructive',
  partial: 'warning',
  missing: 'outline',
}

interface TraceHeaderProps {
  viewModel: TraceRunViewModel
  isLoading?: boolean
  onRefresh?: () => void
}

function TraceIdentifier({ label, value }: { label: string; value?: string }) {
  const displayValue =
    value && value.length > 12
      ? `${value.slice(0, 8)}...${value.slice(-4)}`
      : value

  return (
    <div className="flex min-w-0 items-center gap-space-xs rounded-radius-full border border-line-subtle bg-sunken px-space-sm py-[2px] text-xs text-fg-subtle">
      <span className="shrink-0">{label}</span>
      <span className="font-mono text-fg-muted">{displayValue || '-'}</span>
    </div>
  )
}

export function TraceHeader({
  viewModel,
  isLoading,
  onRefresh,
}: TraceHeaderProps) {
  const { t } = useTranslation()
  const { summary } = viewModel
  return (
    <header className="relative shrink-0 border-b border-line bg-surface">
      <details className="group">
        <summary className="flex min-h-12 min-w-0 cursor-pointer list-none flex-wrap items-center gap-x-space-sm gap-y-space-xs py-space-sm ps-space-md pe-12 text-xs text-fg-muted focus-ring [&::-webkit-details-marker]:hidden">
          <Badge {...badgeLook(STATUS_VARIANT_MAP[viewModel.status])}>
            {t(TRACE_RUN_STATUS_LABEL_KEYS[viewModel.status])}
          </Badge>
          <span className="text-sm font-semibold text-fg">
            {t('agent.trace.trace')}
          </span>
          {summary.spanCount > 0 && (
            <span>
              {t('agent.traceWorkbench.header.spanCount', {
                count: summary.spanCount,
              })}
            </span>
          )}
          {!!summary.totalDuration && (
            <span className="tabular-nums">
              {t('agent.traceWorkbench.diagnostic.total', {
                duration: formatTraceDuration(summary.totalDuration, t),
              })}
            </span>
          )}
          <span className="sr-only">
            {t('agent.traceWorkbench.diagnostic.info')}
          </span>
          <ChevronDown
            aria-hidden
            className="size-icon-sm group-open:rotate-180"
          />
        </summary>
        <div className="flex flex-wrap items-center gap-space-xs px-space-md pb-space-sm">
          <TraceIdentifier
            label={t('agent.trace.session')}
            value={viewModel.sessionId}
          />
          <TraceIdentifier
            label={t('agent.trace.message')}
            value={viewModel.messageId}
          />
        </div>
        <TraceSummaryStrip summary={summary} />
      </details>
      {onRefresh && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="absolute end-space-sm top-space-sm"
          aria-label={t('agent.trace.refresh')}
          onClick={onRefresh}
          loading={isLoading}
        >
          <RefreshCw aria-hidden />
        </Button>
      )}
    </header>
  )
}
