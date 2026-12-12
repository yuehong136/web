import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { AgentRunMode } from '../../../components/agent-run-mode'
import DebugContent from '../../../debug-content'
import type { AgentRuntimeController } from '../types'

interface AgentRunPanelProps {
  controller: AgentRuntimeController
  onOpenConversation: () => void
}

export function AgentRunPanel({
  controller,
  onOpenConversation,
}: AgentRunPanelProps) {
  const { t } = useTranslation()
  const direct = !controller.isTaskMode && !controller.beginInputs.length
  return (
    <div className="space-y-space-lg p-space-md">
      <AgentRunMode mode={controller.sessionId ? 'session' : 'draft'} />
      <div className="space-y-space-xs">
        <h3 className="text-sm font-semibold text-fg">
          {t('agent.runtime.startInput')}
        </h3>
        <p className="text-sm text-fg-muted">
          {direct
            ? t('agent.runtimePanel.runPanel.noInputFields')
            : controller.isTaskMode
              ? t('agent.runtimePanel.runPanel.taskModeHint')
              : t('agent.runtimePanel.runPanel.chatModeHint')}
        </p>
      </div>
      {direct ? (
        <Button type="button" className="w-full" onClick={onOpenConversation}>
          {t('agent.runtime.enterChat')}
        </Button>
      ) : (
        <DebugContent
          canvasId={controller.canvasId}
          parameters={controller.beginInputs}
          prefillValues
          ok={controller.handleRun}
          isNext={false}
          loading={
            controller.loading ||
            controller.saving ||
            controller.creatingSession
          }
          btnText={
            controller.isTaskMode
              ? t('agent.runtime.startRun')
              : t('agent.runtime.enterChat')
          }
          className="min-h-0"
          maxHeight="max-h-none"
        />
      )}
    </div>
  )
}
