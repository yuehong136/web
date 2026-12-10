import { PageEmptyState, AppScene } from '@/components/patterns'
import { cn } from '@/lib/utils'
import { DocumentImageAccess } from '@/hooks/use-document-image'
import { useTranslation } from 'react-i18next'
import { useTranscriptIds } from '@/lib/chat/transcript-store'
import { RuntimeChatMessageList } from '../components/runtime-chat'
import type { RuntimeRows } from '../features/runtime-workbench/runtime-transcript'
import {
  AgentRuntimeStatus,
  type RuntimeAttachment,
} from '../features/runtime-workbench/types'
import type { AgentXCardActionPayload } from '../x-card'
import type { BeginQuery } from '../types'

interface ShareMessageListProps {
  canvasId: string
  rows: RuntimeRows
  status: AgentRuntimeStatus
  title?: string
  prologue?: string
  className?: string
  /** The floating widget reads at the small text size; the page does not. */
  compactText?: boolean
  onSubmitAwaitingInputs: (
    messageId: string,
    values: BeginQuery[],
  ) => void | Promise<void>
  onXCardAction?: (payload: AgentXCardActionPayload) => void | Promise<void>
  onDownloadAttachment?: (file: RuntimeAttachment) => void | Promise<void>
}

export function ShareMessageList({
  canvasId,
  rows,
  status,
  title,
  prologue,
  className,
  compactText,
  onSubmitAwaitingInputs,
  onXCardAction,
  onDownloadAttachment,
}: ShareMessageListProps) {
  const { t } = useTranslation()
  const empty = useTranscriptIds(rows).length === 0

  if (empty) {
    return (
      <div
        className={cn(
          'flex min-h-full items-center justify-center p-space-lg',
          className,
        )}
      >
        <PageEmptyState
          scene={AppScene.WORKSPACE}
          compact
          title={title || t('agent.share.agentShare', 'Agent Share')}
          description={
            prologue ||
            t(
              'agent.share.emptyDescription',
              'Type a message or submit parameters to start.',
            )
          }
        />
      </div>
    )
  }

  return (
    // This transcript runs with a beta token, independent of the browser account.
    <DocumentImageAccess.Provider value={false}>
      <RuntimeChatMessageList
        canvasId={canvasId}
        rows={rows}
        status={status}
        density="flush"
        compactText={compactText}
        className={className}
        onSubmitAwaitingInputs={onSubmitAwaitingInputs}
        onXCardAction={onXCardAction}
        onDownloadAttachment={onDownloadAttachment}
      />
    </DocumentImageAccess.Provider>
  )
}
