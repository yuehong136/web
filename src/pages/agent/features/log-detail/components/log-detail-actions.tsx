import { Button } from '@/components/ui/button'
import { downloadJsonFile } from '@/lib/download'
import { copyToClipboard } from '@/lib/utils'
import { toast } from '@/lib/toast'
import type { AgentTraceItem } from '@/types/agent'
import { Copy, Download, RefreshCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { LogDetailViewModel } from '../types'

interface LogDetailActionsProps {
  viewModel: LogDetailViewModel
  onRefetchTrace: () => void
}
function collectTracePaths(items: AgentTraceItem[], prefix = ''): string[] {
  return items.flatMap((item) => {
    const name = item.component_name || item.component_id || 'Unknown'
    const path = prefix ? `${prefix} > ${name}` : name
    return [path, ...collectTracePaths(item.traces || [], path)]
  })
}

async function copyText(
  text: string,
  successMessage: string,
  failureMessage: string,
) {
  try {
    await copyToClipboard(text)
    toast.success(successMessage)
  } catch {
    toast.error(failureMessage)
  }
}

export function LogDetailActions({
  viewModel,
  onRefetchTrace,
}: LogDetailActionsProps) {
  const { t } = useTranslation()
  const copyFailedMessage = t('common.copyFailed')
  const rawJson = viewModel.rawSession || viewModel
  const terminalWithEmptyTrace =
    viewModel.traceItems.length === 0 &&
    viewModel.traceUnavailableReason === 'redis-evicted'

  return (
    <div className="flex flex-wrap items-center gap-space-xs">
      {viewModel.sessionId ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            void copyText(
              viewModel.sessionId || '',
              t('agent.trace.sessionIdCopied', 'Session ID copied'),
              copyFailedMessage,
            )
          }}
        >
          <Copy className="size-4" />
          {t('agent.runtimePanel.logDetail.copySessionId')}
        </Button>
      ) : null}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          void copyText(
            JSON.stringify(rawJson, null, 2),
            t('agent.trace.rawJsonCopied', 'Raw JSON copied'),
            copyFailedMessage,
          )
        }}
      >
        <Copy className="size-4" />
        {t('agent.runtimePanel.logDetail.copyRawJson')}
      </Button>
      {viewModel.traceItems.length ? (
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              downloadJsonFile(viewModel.traceItems, 'agent-trace.json')
            }
          >
            <Download className="size-4" />
            {t('agent.runtimePanel.logDetail.downloadTrace')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void copyText(
                collectTracePaths(viewModel.traceItems).join('\n'),
                t('agent.trace.tracePathsCopied', 'Trace paths copied'),
                copyFailedMessage,
              )
            }}
          >
            <Copy className="size-4" />
            {t('agent.runtimePanel.logDetail.copyTracePaths')}
          </Button>
        </>
      ) : null}
      {terminalWithEmptyTrace ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRefetchTrace}
        >
          <RefreshCcw className="size-4" />
          {t('agent.runtimePanel.logDetail.refetchTrace')}
        </Button>
      ) : null}
    </div>
  )
}
