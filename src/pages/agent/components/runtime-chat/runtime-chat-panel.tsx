import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { AppScene, PageEmptyState } from '@/components/patterns'
import { ChatScrollViewport } from '@/components/patterns/chat/chat-scroll-viewport'
import { useTranscriptIds } from '@/lib/chat/transcript-store'
import {
  useRuntimeAwaitsInput,
  useRuntimeLastQuestionId,
  type RuntimeRows,
} from '../../features/runtime-workbench/runtime-transcript'
import {
  AgentRuntimeStatus,
  type RuntimeAttachment,
} from '../../features/runtime-workbench/types'
import type { BeginQuery } from '../../types'
import type { AgentXCardActionPayload } from '../../x-card'
import {
  RuntimeChatComposer,
  type RuntimeChatComposerProps,
} from './runtime-chat-composer'
import { RuntimeChatMessageList } from './runtime-chat-message-list'
import type { RuntimeChatComposerMode, RuntimeChatSendRequest } from './types'

export type RuntimeComposerControls = Pick<
  RuntimeChatComposerProps,
  'draft' | 'onDraftChange' | 'composerRef'
>

interface RuntimeChatPanelProps {
  composer?: RuntimeComposerControls
  canvasId?: string
  userAvatar?: ReactNode
  userId?: string
  rows: RuntimeRows
  status: AgentRuntimeStatus
  isTaskMode?: boolean
  composerMode: RuntimeChatComposerMode
  density?: 'comfortable' | 'compact'
  emptyTitle?: string
  emptyDescription?: string
  taskModeEmptyTitle?: string
  taskModeEmptyDescription?: string
  onSend: (request: RuntimeChatSendRequest) => Promise<void>
  onStop: () => Promise<void>
  onSubmitAwaitingInputs: (
    messageId: string,
    values: BeginQuery[],
  ) => void | Promise<void>
  onXCardAction?: (payload: AgentXCardActionPayload) => void | Promise<void>
  onDownloadAttachment?: (file: RuntimeAttachment) => void | Promise<void>
}

export function RuntimeChatPanel({
  composer,
  canvasId,
  rows,
  userAvatar,
  userId,
  status,
  isTaskMode = false,
  composerMode,
  density = 'comfortable',
  emptyTitle,
  emptyDescription,
  taskModeEmptyTitle,
  taskModeEmptyDescription,
  onSend,
  onStop,
  onSubmitAwaitingInputs,
  onXCardAction,
  onDownloadAttachment,
}: RuntimeChatPanelProps) {
  const { t } = useTranslation()
  const showComposer =
    composerMode !== 'hidden' && !isTaskMode && Boolean(canvasId)
  const isCompact = density === 'compact'
  // The panel reads what it needs of the thread, so a streamed chunk renders
  // the answer's row and not the panel around it.
  const empty = useTranscriptIds(rows).length === 0
  const lastQuestionId = useRuntimeLastQuestionId(rows)
  const awaitsInput = useRuntimeAwaitsInput(rows)

  return (
    <section className="flex h-full min-h-0 flex-1 flex-col bg-surface">
      <div className="flex min-h-0 flex-1 flex-col">
        {empty ? (
          <div className="flex h-full min-h-0 items-center justify-center overflow-auto p-space-md">
            <PageEmptyState
              scene={AppScene.WORKSPACE}
              compact={isCompact}
              title={
                isTaskMode
                  ? (taskModeEmptyTitle ??
                    t('agent.runtimePanel.chatPanel.taskModeTitle'))
                  : (emptyTitle ?? t('agent.runtimePanel.chatPanel.emptyTitle'))
              }
              description={
                isTaskMode
                  ? (taskModeEmptyDescription ??
                    t('agent.runtimePanel.chatPanel.taskModeDescription'))
                  : (emptyDescription ??
                    t('agent.runtimePanel.chatPanel.emptyDescription'))
              }
            />
          </div>
        ) : (
          // A sent question is anchored near the top while the run answers.
          <ChatScrollViewport
            anchorKey={lastQuestionId}
            isStreaming={status === AgentRuntimeStatus.RUNNING}
            className="h-full"
          >
            <RuntimeChatMessageList
              canvasId={canvasId || ''}
              rows={rows}
              userAvatar={userAvatar}
              userId={userId}
              status={status}
              density={density}
              onSubmitAwaitingInputs={onSubmitAwaitingInputs}
              onXCardAction={onXCardAction}
              privateAttachments
              onDownloadAttachment={onDownloadAttachment}
            />
          </ChatScrollViewport>
        )}
      </div>

      {showComposer ? (
        <RuntimeChatComposer
          {...composer}
          canvasId={canvasId}
          status={status}
          disabled={awaitsInput}
          isTaskMode={isTaskMode}
          density={composerMode === 'compact' ? 'compact' : density}
          placeholder={t('agent.runtimePanel.chatPanel.placeholder')}
          onSend={onSend}
          onStop={onStop}
        />
      ) : null}
    </section>
  )
}
