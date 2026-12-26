import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { LogDetail } from '../../log-detail'
import type { AgentRuntimeController } from '../types'
import { buildRuntimeThoughtChainNodes } from '../thought-chain-utils'
import { RuntimeThoughtChain } from './runtime-thought-chain'

interface RuntimeLogPanelProps {
  controller: AgentRuntimeController
  historyId?: string
}

export function RuntimeLogPanel({
  controller,
  historyId,
}: RuntimeLogPanelProps) {
  if (historyId && controller.canvasId) {
    return (
      <LogDetail
        key={historyId}
        mode="session"
        canvasId={controller.canvasId}
        sessionId={historyId}
      />
    )
  }
  return <LiveLog controller={controller} />
}

function LiveLog({ controller }: RuntimeLogPanelProps) {
  const { t } = useTranslation()
  const nodes = useMemo(
    () =>
      buildRuntimeThoughtChainNodes(controller.logEvents, controller.loading),
    [controller.logEvents, controller.loading],
  )

  const timeline = (
    <>
      <h3 className="text-sm font-semibold text-fg">
        {t('agent.runtimePanel.logPanel.nodeTimeline')}
      </h3>
      {nodes.length ? (
        <RuntimeThoughtChain
          key={controller.currentMessageId}
          nodes={nodes}
          canvasId={controller.canvasId}
        />
      ) : (
        <p className="text-sm text-fg-muted">
          {controller.loading
            ? t('agent.runtimePanel.progress.waitingForFirstStep')
            : t('agent.runtimePanel.progress.noEvents')}
        </p>
      )}
    </>
  )
  return (
    <div className="min-w-0 space-y-space-md p-space-md">
      <LogDetail mode="live" controller={controller}>
        {timeline}
      </LogDetail>
    </div>
  )
}
