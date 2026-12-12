import { useTranslation } from 'react-i18next'
import { LogDetail } from '../../log-detail'
import { AgentRuntimeStatus, type AgentRuntimeController } from '../types'
import { useMemo } from 'react'
import { buildRuntimeThoughtChainNodes } from '../thought-chain-utils'
import { RuntimeThoughtChain } from './runtime-thought-chain'

interface RuntimeLogPanelProps {
  controller: AgentRuntimeController
}

export function RuntimeLogPanel({ controller }: RuntimeLogPanelProps) {
  const { t } = useTranslation()
  const terminal =
    controller.status === AgentRuntimeStatus.SUCCESS ||
    controller.status === AgentRuntimeStatus.ERROR ||
    controller.status === AgentRuntimeStatus.INTERRUPTED ||
    controller.status === AgentRuntimeStatus.STOPPED
  const nodes = useMemo(
    () =>
      buildRuntimeThoughtChainNodes(controller.logEvents, controller.loading),
    [controller.logEvents, controller.loading],
  )

  return (
    <div className="min-w-0 space-y-space-md p-space-md">
      <h3 className="text-sm font-semibold text-fg">
        {t('agent.runtimePanel.logPanel.nodeTimeline')}
      </h3>
      {nodes.length ? (
        <RuntimeThoughtChain key={controller.currentMessageId} nodes={nodes} />
      ) : (
        <p className="text-sm text-fg-muted">
          {controller.loading
            ? t('agent.runtimePanel.progress.waitingForFirstStep')
            : t('agent.runtimePanel.progress.noEvents')}
        </p>
      )}
      {terminal && controller.summary.lastRunAt !== undefined && (
        <LogDetail mode="live" controller={controller} />
      )}
    </div>
  )
}
