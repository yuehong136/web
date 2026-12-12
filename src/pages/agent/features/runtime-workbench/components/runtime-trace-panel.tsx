import { memo, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Trace } from '@/components/patterns/chat/trace'
import type { INodeEvent } from '../../../hooks/use-node-loading'
import { buildRuntimeThoughtChainNodes } from '../thought-chain-utils'
import { RuntimeThoughtChain } from './runtime-thought-chain'

interface RuntimeTracePanelProps {
  events: INodeEvent[]
  loading: boolean
}

/** Keep a response's steps in the transcript after the workspace moves on
 * to a new run. A closed connection is not evidence that every step finished. */
export const RuntimeTracePanel = memo(function RuntimeTracePanel({
  events,
  loading,
}: RuntimeTracePanelProps) {
  const { t } = useTranslation()
  const nodes = useMemo(
    () => buildRuntimeThoughtChainNodes(events, loading),
    [events, loading],
  )
  if (!nodes.length) return null
  const failed = nodes.filter((node) => node.status === 'error').length
  const running = nodes.filter((node) => node.status === 'loading').length
  const pending = nodes.some((node) => node.status === 'abort')

  return (
    <Trace
      title={t('agent.runtimePanel.logPanel.nodeTimeline')}
      summary={
        <>
          <span>
            {t('agent.runtimePanel.tracePanel.stepCount', {
              count: nodes.length,
            })}
          </span>
          {running > 0 && (
            <span className="text-shimmer">
              {t('agent.runtimePanel.tracePanel.runningCount', {
                count: running,
              })}
            </span>
          )}
          {failed > 0 && (
            <span className="text-danger-fg">
              {t('agent.runtimePanel.tracePanel.failedCount', {
                count: failed,
              })}
            </span>
          )}
          {pending && (
            <span className="text-warning-fg">
              {t('agent.runtimePanel.progress.observed')}
            </span>
          )}
        </>
      }
    >
      <li className="run-step max-h-80 overflow-auto">
        <RuntimeThoughtChain nodes={nodes} compact />
      </li>
    </Trace>
  )
})
