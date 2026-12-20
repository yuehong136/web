import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { TranscriptList } from '@/components/chat/chat-transcript'
import { useTranscript, useTranscriptIds } from '@/lib/chat/transcript-store'
import { cn, copyToClipboard } from '@/lib/utils'
import { toast } from '@/lib/toast'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import {
  createRuntimeRows,
  type RuntimeRows,
} from '../../features/runtime-workbench/runtime-transcript'
import {
  AgentRuntimeStatus,
  type RuntimeMessage,
} from '../../features/runtime-workbench/types'
import { RuntimeChatRow, type RuntimeChatRowHandlers } from './runtime-chat-row'

const ReferenceDetailSheet = lazy(
  () => import('@/components/chat/ReferenceDetailSheet'),
)

interface RuntimeChatMessageListProps extends Pick<
  RuntimeChatRowHandlers,
  'onSubmitAwaitingInputs' | 'onXCardAction' | 'onDownloadAttachment'
> {
  privateAttachments?: boolean
  canvasId: string
  /** The rows to show: a run's own (`RuntimeTranscript.rows`) or a stored list's. */
  rows: RuntimeRows
  status: AgentRuntimeStatus
  density?: 'comfortable' | 'compact' | 'flush'
  /** Small answer text for a narrow host; a compact list has it already. */
  compactText?: boolean
  className?: string
  /** Caller-owned identity; absent for anonymous visitors and unowned history. */
  userAvatar?: ReactNode
  userId?: string
}

/** Rows for a list that is not written to, e.g. a stored session's transcript. */
export function useRuntimeRowsOf(messages: RuntimeMessage[]): RuntimeRows {
  return useMemo(() => createRuntimeRows(messages), [messages])
}

/** The row of the newest answer; system notes read like answers. */
const newestAnswerKey = (state: {
  messages: RuntimeMessage[]
  ids: readonly string[]
}) => state.ids[state.messages.findLastIndex((row) => row.role !== 'user')]

export function RuntimeChatMessageList({
  canvasId,
  rows,
  status,
  density = 'comfortable',
  compactText = density === 'compact',
  className,
  userAvatar,
  userId,
  onSubmitAwaitingInputs,
  onXCardAction,
  privateAttachments,
  onDownloadAttachment,
}: RuntimeChatMessageListProps) {
  const { t } = useTranslation()
  const ids = useTranscriptIds(rows)
  const newestAnswer = useTranscript(rows, newestAnswerKey)
  const [detail, setDetail] = useState<{
    chunk: ReferenceChunk
    chunks: ReferenceChunk[]
  } | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)

  const handleViewReference = useCallback(
    (chunk: ReferenceChunk, chunks: ReferenceChunk[]) => {
      setDetail({ chunk, chunks })
      setDetailOpen(true)
    },
    [],
  )

  const handleCopy = useCallback(
    (content: string) => {
      void copyToClipboard(content).then(
        () => toast.success(t('agent.share.copiedToClipboard')),
        () => toast.error(t('agent.share.copyFailedRetry')),
      )
    },
    [t],
  )

  // The caller's handlers may be new on any of its renders; rows get ones
  // that never change and call the latest. A handler that is absent stays
  // absent, since a row offers no download without one.
  const handlers = useRef({
    onSubmitAwaitingInputs,
    onXCardAction,
    onDownloadAttachment,
  })
  useEffect(() => {
    handlers.current = {
      onSubmitAwaitingInputs,
      onXCardAction,
      onDownloadAttachment,
    }
  })
  const submitAwaitingInputs = useCallback<
    RuntimeChatRowHandlers['onSubmitAwaitingInputs']
  >((id, values) => handlers.current.onSubmitAwaitingInputs(id, values), [])
  const hasXCardAction = Boolean(onXCardAction)
  const xCardAction = useMemo<RuntimeChatRowHandlers['onXCardAction']>(
    () =>
      hasXCardAction
        ? (payload) => handlers.current.onXCardAction?.(payload)
        : undefined,
    [hasXCardAction],
  )
  const hasDownload = Boolean(onDownloadAttachment)
  const downloadAttachment = useMemo<
    RuntimeChatRowHandlers['onDownloadAttachment']
  >(
    () =>
      hasDownload
        ? (file) => handlers.current.onDownloadAttachment?.(file)
        : undefined,
    [hasDownload],
  )

  const running = status === AgentRuntimeStatus.RUNNING

  return (
    <>
      <div
        className={cn(
          'runtime-chat-message-list mx-auto w-full',
          density === 'flush'
            ? 'max-w-full px-0'
            : density === 'compact'
              ? 'max-w-full px-space-md'
              : 'max-w-4xl px-space-lg',
          className,
        )}
      >
        <TranscriptList>
          {ids.map((id, index) => {
            const latest = index === ids.length - 1
            return (
              <RuntimeChatRow
                key={id}
                rows={rows}
                rowKey={id}
                canvasId={canvasId}
                latest={latest}
                running={latest && running}
                persistent={id === newestAnswer}
                compact={compactText}
                userAvatar={userAvatar}
                userId={userId}
                onSubmitAwaitingInputs={submitAwaitingInputs}
                onXCardAction={xCardAction}
                privateAttachments={privateAttachments}
                onDownloadAttachment={downloadAttachment}
                onViewReference={handleViewReference}
                onCopy={handleCopy}
              />
            )
          })}
        </TranscriptList>
      </div>
      {detail && (
        <Suspense fallback={<output>{t('common.loading')}</output>}>
          <ReferenceDetailSheet
            open={detailOpen}
            onOpenChange={setDetailOpen}
            chunk={detail.chunk}
            allChunks={detail.chunks}
          />
        </Suspense>
      )}
    </>
  )
}
