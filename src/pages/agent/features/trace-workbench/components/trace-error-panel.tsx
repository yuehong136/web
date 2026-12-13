import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { TraceSpanViewModel } from '@/pages/agent/adapters/trace'
import { maskSensitivePayload } from '@/pages/agent/adapters/trace-utils'

interface TraceErrorPanelProps {
  span?: TraceSpanViewModel
}

export function TraceErrorPanel({ span }: TraceErrorPanelProps) {
  const { t } = useTranslation()
  if (!span || span.status !== 'error') {
    return (
      <div className="p-space-lg">
        <div className="flex flex-col items-center justify-center rounded-radius-md bg-surface px-space-lg py-space-xl text-center">
          <CheckCircle2 className="size-8 text-success-fg" />
          <div className="mt-space-sm text-sm font-semibold text-fg">
            {t('agent.traceWorkbench.errorPanel.empty')}
          </div>
          <div className="mt-space-xs text-xs text-fg-subtle">
            {t('agent.traceWorkbench.errorPanel.emptyHint')}
          </div>
        </div>
      </div>
    )
  }

  const detail = span.error || span.message
  return (
    <div className="p-space-md">
      <section className="min-w-0 rounded-radius-md border border-line bg-surface p-space-base">
        <h5 className="flex items-center gap-space-xs text-sm font-semibold text-danger-fg">
          <AlertTriangle aria-hidden className="size-icon-sm" />
          {t('agent.traceWorkbench.errorPanel.spanError')}
        </h5>
        <pre className="mt-space-sm max-h-64 overflow-auto text-xs leading-relaxed wrap-anywhere whitespace-pre-wrap text-fg-muted">
          {detail
            ? String(maskSensitivePayload(detail))
            : t('agent.traceWorkbench.diagnostic.unknown')}
        </pre>
      </section>
    </div>
  )
}
