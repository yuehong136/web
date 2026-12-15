import { memo, useMemo } from 'react'
import { CircleAlert, LoaderCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { RunTrace } from '@/components/patterns/chat/trace'
import type { INodeEvent } from '../../../hooks/use-node-loading'
import { activeRuntimeToolCall } from '../runtime-tool-calls'
import {
  buildRuntimeThoughtChainNodes,
  resolveRuntimeThoughtNodeName,
} from '../thought-chain-utils'
import { RuntimeThoughtChain } from './runtime-thought-chain'
import {
  RuntimeToolCallTime,
  runtimeToolCallLabel,
} from './runtime-tool-call-rows'

interface RuntimeTracePanelProps {
  events: INodeEvent[]
  loading: boolean
  messageError?: string
}

/** Keep a response's steps in the transcript after the workspace moves on
 * to a new run. A closed connection is not evidence that every step finished. */
export const RuntimeTracePanel = memo(function RuntimeTracePanel({
  events,
  loading,
  messageError,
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
  // A single outstanding operation can be named without suggesting which
  // of several simultaneous steps failed. Arguments stay inside the step.
  const attention = nodes.filter((node) => node.status !== 'success')
  const operation =
    attention.length === 1 &&
    attention[0].componentName &&
    attention[0].componentName !== attention[0].componentId
      ? resolveRuntimeThoughtNodeName(attention[0], t)
      : undefined
  // The collapsed panel still says what the answer is waiting for, and for how long.
  const tool = activeRuntimeToolCall(nodes.flatMap((node) => node.tools))
  // Said on the closed panel too: an answer that used no tool reads like any other.
  const toolsUnused = nodes.some((node) => node.warnings.length > 0)

  return (
    <RunTrace
      contentClassName="run-step ms-0 border-s-0 ps-0"
      title={t('agent.runtimePanel.logPanel.nodeTimeline')}
      icon={
        failed ? (
          <CircleAlert className="text-danger-fg" />
        ) : running ? (
          <LoaderCircle className="animate-spin motion-reduce:animate-none" />
        ) : undefined
      }
      summary={
        <>
          {operation && (
            <span className="run-trace-operation" title={operation}>
              {operation}
            </span>
          )}
          <span>
            {t('agent.runtimePanel.tracePanel.stepCount', {
              count: nodes.length,
            })}
          </span>
          {tool ? (
            <span
              className="inline-flex min-w-0 items-baseline gap-space-2xs"
              data-active-tool-call
            >
              <span className="text-shimmer">
                {runtimeToolCallLabel(tool, t)}
              </span>
              <RuntimeToolCallTime call={tool} />
            </span>
          ) : (
            running > 0 && (
              <span className="text-shimmer">
                {t('agent.runtimePanel.tracePanel.runningCount', {
                  count: running,
                })}
              </span>
            )
          )}
          {failed > 0 && (
            <span className="text-danger-fg">
              {t('agent.runtimePanel.tracePanel.failedCount', {
                count: failed,
              })}
            </span>
          )}
          {toolsUnused && (
            <span className="text-warning-fg" data-tools-unused>
              {t('agent.runtimePanel.tracePanel.toolsUnused')}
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
      {/* The transcript scrolls. Each long payload already bounds its own scroll. */}
      <RuntimeThoughtChain nodes={nodes} compact messageError={messageError} />
    </RunTrace>
  )
})
