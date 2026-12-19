import { PageEmptyState, AppScene } from '@/components/patterns'
import { cn } from '@/lib/utils'
import {
  DocumentImageAccess,
  SharedRunImages,
} from '@/hooks/use-document-image'
import { SharedTrace } from '../components/runtime-chat/runtime-chat-row'
import { SharedToolTrace } from './shared-tool-trace'
import { useMemo, useCallback, useId } from 'react'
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
  /** The session and the share token it runs with: what its viewer reads the images its tools made by. */
  sessionId: string | null
  betaToken: string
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
  sessionId,
  betaToken,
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
  // useShareVisit remounts this tree whenever the credential changes.
  const visit = useId()
  const sharedRun = useMemo(
    () =>
      sessionId && betaToken
        ? { agentId: canvasId, sessionId, betaToken, visit }
        : null,
    [canvasId, sessionId, betaToken, visit],
  )

  const renderTrace = useCallback(
    (messageId: string) => (
      <SharedToolTrace
        key={messageId}
        agent={canvasId}
        message={messageId}
        token={betaToken}
      />
    ),
    [canvasId, betaToken],
  )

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
          title={title || t('agent.share.agentShare')}
          description={prologue || t('agent.share.emptyDescription')}
        />
      </div>
    )
  }

  return (
    // This transcript runs with a beta token, independent of the browser account:
    // the account's images are closed here, and the token authorizes each citation and tool image.
    <DocumentImageAccess.Provider value={false}>
      <SharedRunImages.Provider value={sharedRun}>
        <SharedTrace.Provider value={renderTrace}>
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
        </SharedTrace.Provider>
      </SharedRunImages.Provider>
    </DocumentImageAccess.Provider>
  )
}
