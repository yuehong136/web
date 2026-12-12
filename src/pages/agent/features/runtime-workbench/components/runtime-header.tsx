import { useTranslation } from 'react-i18next'
import { ExternalLink, Plus, RotateCcw, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { Button } from '@/components/ui/button'
import { useFetchAgent } from '@/hooks/use-agent-request'
import { resolveLocalizedText } from '@/lib/agent'
import { RuntimeWorkbenchView, type AgentRuntimeController } from '../types'
import { SessionPicker } from './session-picker'

interface RuntimeHeaderProps {
  controller: AgentRuntimeController
  onClose: () => void
  onReset: () => void
  onViewChange: (view: RuntimeWorkbenchView) => void
  historyId?: string
}

export function RuntimeHeader({
  controller,
  onClose,
  onReset,
  onViewChange,
  historyId,
}: RuntimeHeaderProps) {
  const { t } = useTranslation()
  const { agent } = useFetchAgent(controller.canvasId)
  const agentName = resolveLocalizedText(agent?.title, t('agent.unnamedAsset'))
  const visibleSessionId = historyId || controller.sessionId
  const session = historyId
    ? t('agent.runtimePanel.header.historySession')
    : controller.summary.sessionName ||
      t('agent.runtimePanel.header.liveUnnamed')
  const newSession = t('agent.runtimePanel.header.newSession')
  const reset = t('agent.runtimePanel.header.reset')
  const explore = t('agent.runtime.viewInExplore')
  const busy = controller.loading || controller.creatingSession

  return (
    <header className="flex shrink-0 items-center gap-space-sm px-space-md pt-space-md pb-space-xs">
      <EntityAvatar
        name={agentName}
        src={agent?.avatar}
        seed={controller.canvasId}
        badge="agent"
      />
      <div className="min-w-0 flex-1">
        <h2
          className="truncate text-sm font-semibold text-fg"
          title={agentName}
        >
          {agentName}
        </h2>
        <p className="truncate text-xs text-fg-muted" title={visibleSessionId}>
          {visibleSessionId ? session : t('agent.runtime.mode.draft')}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-space-2xs">
        <SessionPicker
          canvasId={controller.canvasId}
          currentSessionId={controller.sessionId}
          viewingSessionId={historyId}
          onSelect={(sessionId) => {
            controller.handleSwitchViewingSession(sessionId)
            onViewChange(
              sessionId
                ? RuntimeWorkbenchView.LOG
                : controller.isTaskMode && !controller.hasMessages
                  ? RuntimeWorkbenchView.RUN
                  : RuntimeWorkbenchView.CONVERSATION,
            )
          }}
        />
        {controller.canvasId && visibleSessionId ? (
          <Button asChild variant="ghost" size="icon-sm">
            <Link
              title={explore}
              aria-label={explore}
              to={`/agent/${controller.canvasId}/explore?sessionId=${encodeURIComponent(visibleSessionId)}`}
            >
              <ExternalLink aria-hidden />
            </Link>
          </Button>
        ) : null}
        {!historyId && (
          <>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              title={newSession}
              aria-label={newSession}
              loading={controller.creatingSession}
              disabled={busy}
              onClick={() => void controller.handleCreateSession()}
            >
              <Plus aria-hidden />
            </Button>
            {(controller.hasMessages ||
              controller.hasLogs ||
              controller.lastError) && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={onReset}
                disabled={busy}
                title={reset}
                aria-label={reset}
              >
                <RotateCcw aria-hidden />
              </Button>
            )}
          </>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onClose}
          title={t('agent.runtimePanel.header.close')}
          aria-label={t('agent.runtimePanel.header.close')}
        >
          <X aria-hidden />
        </Button>
      </div>
    </header>
  )
}
