import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { useCurrentUserAvatar } from '@/hooks/use-current-user-avatar'
import { memo, useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/lib/toast'
import type { RuntimeComposerControls } from '../../../components/runtime-chat/runtime-chat-panel'
import { EMPTY_RUNTIME_CHAT_DRAFT } from '../../../components/runtime-chat/types'
import { RuntimeChatPanel } from '../../../components/runtime-chat'
import { downloadRuntimeAttachment } from '../../../components/runtime-chat/download-runtime-attachment'
import type { AgentRuntimeController, RuntimeAttachment } from '../types'

interface AgentChatBoxProps {
  controller: AgentRuntimeController
  composer: RuntimeComposerControls
}

function AgentChatBoxBase({ controller, composer }: AgentChatBoxProps) {
  const { t } = useTranslation()
  const user = useCurrentUserAvatar()
  // One node for every render, so a change of the run's status does not
  // render the rows.
  const userAvatar = useMemo(
    () => <EntityAvatar {...user} shape="circle" />,
    [user],
  )
  const handleDownloadAttachment = useCallback(
    async (file: RuntimeAttachment) => {
      try {
        await downloadRuntimeAttachment(file, t)
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : t('agent.runtimePanel.chatBox.downloadFailed'),
        )
      }
    },
    [t],
  )

  return (
    <RuntimeChatPanel
      canvasId={controller.canvasId}
      rows={controller.rows}
      userId={user.seed}
      userAvatar={userAvatar}
      status={controller.status}
      isTaskMode={controller.isTaskMode}
      composerMode={controller.isTaskMode ? 'hidden' : 'compact'}
      density="compact"
      emptyTitle={t('agent.runtimePanel.chatBox.emptyTitle')}
      emptyDescription={t('agent.runtimePanel.chatBox.emptyDescription')}
      taskModeEmptyTitle={t('agent.runtimePanel.chatPanel.taskModeTitle')}
      taskModeEmptyDescription={t(
        'agent.runtimePanel.chatBox.taskModeDescription',
      )}
      composer={composer}
      onSend={(submitted) =>
        controller.handleSendMessage(submitted, () => {
          // Edits made while the graph was being saved belong to the next run.
          composer.onDraftChange?.((current) =>
            current === submitted ? EMPTY_RUNTIME_CHAT_DRAFT : current,
          )
        })
      }
      onStop={controller.handleStop}
      onSubmitAwaitingInputs={controller.handleSubmitAwaitingInputs}
      onXCardAction={controller.handleXCardAction}
      onDownloadAttachment={handleDownloadAttachment}
    />
  )
}

export const AgentChatBox = memo(AgentChatBoxBase)
