import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Copy, MessageSquare } from 'lucide-react'
import { memoryAPI } from '@/api/memory'
import {
  editableMemoryId,
  useManagedEntry,
  useMemoryCapabilities,
} from '@/hooks/use-memory-revisions'
import { useMemoryEdit } from '@/hooks/use-memory-edit'
import { memoryKeys } from '@/hooks/use-memory'
import { useCopyFeedback } from '@/hooks/use-copy-feedback'
import { useLeaveGuard } from '@/hooks/use-leave-guard'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  PageErrorState,
  PageLoadingState,
} from '@/components/patterns/page-states'
import { MemoryContentEditor } from './memory-content-editor'
import { MemoryDisclosure } from './memory-disclosure'
import { MemoryRevisionPanel } from './memory-revision-panel'
import { MemoryStatusBadge, MemoryTypeBadge } from './memory-labels'
import { parseMemoryConversation } from './memory-lifecycle'
import { MemoryTime } from './memory-time'
import type { MemoryMessage } from '@/types/memory'
import './memory.css'

export function MemoryMessageInspector({
  memoryId,
  message,
  onClose,
  finalFocus,
}: {
  memoryId: string
  message: MemoryMessage | null
  onClose: () => void
  finalFocus?: () => HTMLElement | null
}) {
  const { t } = useTranslation()
  // The text itself and the step-by-step editor below it: one question for both.
  const [textDirty, setTextDirty] = useState(false)
  const [stepsDirty, setStepsDirty] = useState(false)
  const dirty = textDirty || stepsDirty
  const [asking, setAsking] = useState(false)
  const leaving = useLeaveGuard(dirty)
  const sheet = useRef<HTMLDivElement>(null)
  return (
    <Sheet
      open={!!message}
      onOpenChange={(open) => {
        if (open) return
        if (dirty) setAsking(true)
        else onClose()
      }}
    >
      <SheetContent
        ref={sheet}
        // Opened to be read: a phone brings up its keyboard on a tap, not before.
        initialFocus={sheet}
        finalFocus={finalFocus}
        className="memory-view flex w-full flex-col gap-0 p-0 outline-hidden sm:max-w-xl"
        closeLabel={t('common.close')}
      >
        <SheetHeader className="pr-space-3xl border-b border-line-subtle p-space-lg">
          <SheetTitle>{t('memory.workspace.inspect')}</SheetTitle>
          <SheetDescription>
            {t('memory.workspace.inspectDescription')}
          </SheetDescription>
        </SheetHeader>
        {message && (
          <MemoryRecord
            key={`${memoryId}:${message.message_id}`}
            memoryId={memoryId}
            message={message}
            onTextDirty={setTextDirty}
            onStepsDirty={setStepsDirty}
          />
        )}
        <ConfirmDialog
          open={asking || leaving.held}
          onOpenChange={(open) => {
            setAsking(open)
            if (!open) leaving.stay()
          }}
          variant="destructive"
          title={t('memory.edit.discardTitle')}
          description={t('memory.edit.discardNote')}
          cancelLabel={t('memory.edit.keepEditing')}
          confirmLabel={t('memory.edit.discard')}
          onConfirm={() => {
            setAsking(false)
            if (leaving.held) leaving.leave()
            else onClose()
          }}
        />
      </SheetContent>
    </Sheet>
  )
}

function MemoryRecord({
  memoryId,
  message,
  onTextDirty,
  onStepsDirty,
}: {
  memoryId: string
  message: MemoryMessage
  onTextDirty: (dirty: boolean) => void
  onStepsDirty: (dirty: boolean) => void
}) {
  const { t } = useTranslation()
  const { copyWithFeedback } = useCopyFeedback()
  const id = editableMemoryId(message.message_id)
  const query = useQuery({
    queryKey: memoryKeys.messageContent(memoryId, String(message.message_id)),
    queryFn: () => memoryAPI.message.getContent(memoryId, message.message_id),
    enabled: !!id,
  })
  const capabilities = useMemoryCapabilities(memoryId)
  const entryQuery = useManagedEntry(
    memoryId,
    id ?? '',
    capabilities.data?.revisions?.supported === true &&
      !!id &&
      message.message_type !== 'raw',
  )
  const entry = entryQuery.data
  const edit = useMemoryEdit(memoryId, entry)
  const refresh = () => {
    void entryQuery.refetch()
    void capabilities.refetch()
  }
  // A managed entry owns its text: the message it came from may be superseded.
  const content = entry
    ? (entry.current.content ?? '')
    : (query.data?.content ?? message.content ?? '')
  const parsed = parseMemoryConversation(content)
  const vector = query.data?.content_embed
  const withdrawn = !!entry && entry.current.content === null
  return (
    <div className="min-h-0 flex-1 space-y-space-lg overflow-auto p-space-lg">
      {entry?.state === 'active' && !withdrawn ? (
        <MemoryContentEditor
          memoryId={memoryId}
          entry={entry}
          edit={edit}
          onDirtyChange={onTextDirty}
          onRefresh={refresh}
        />
      ) : withdrawn ? (
        <p className="text-sm text-fg-muted">
          {t('memory.revisions.redacted')}
        </p>
      ) : (query.isPending || query.isFetching) && !!id ? (
        <PageLoadingState />
      ) : query.isError ? (
        <PageErrorState
          description={t('memory.messages.loadContentFailed')}
          onRetry={() => query.refetch()}
        />
      ) : message.message_type === 'raw' && parsed.user ? (
        <div className="space-y-space-base">
          <section className="rounded-radius-lg bg-sunken p-space-base">
            <h3 className="mb-space-sm text-xs font-medium text-fg-muted">
              {t('memory.messages.userInput')}
            </h3>
            <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">
              {parsed.user}
            </p>
          </section>
          <section>
            <h3 className="mb-space-sm flex items-center gap-space-sm text-xs font-medium text-fg-muted">
              <MessageSquare aria-hidden="true" className="size-icon-sm" />
              {t('memory.messages.agentResponse')}
            </h3>
            <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">
              {parsed.answer}
            </p>
          </section>
        </div>
      ) : (
        <p className="text-base leading-relaxed break-words whitespace-pre-wrap">
          {content || t('memory.workspace.noContent')}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-space-sm text-xs text-fg-subtle">
        <MemoryTypeBadge type={message.message_type} />
        <MemoryStatusBadge message={message} />
        <MemoryTime value={message.valid_at} full className="tabular-nums" />
        {message.forget_at && message.forget_at !== 'None' && (
          <span className="tabular-nums">
            {t('memory.messages.forgetAt')}{' '}
            <MemoryTime value={message.forget_at} full />
          </span>
        )}
      </div>
      <div>
        <MemoryRevisionPanel
          memoryId={memoryId}
          message={message}
          edit={edit}
          onDirtyChange={onStepsDirty}
        />
        <MemoryDisclosure title={t('memory.workspace.technicalDetails')}>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-space-base gap-y-space-xs text-xs">
            <dt className="text-fg-subtle">{t('memory.messages.sessionId')}</dt>
            <dd className="flex min-w-0 items-center gap-space-xs font-mono break-all">
              {message.session_id}
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t('memory.workspace.copySession')}
                onClick={() =>
                  copyWithFeedback(message.session_id, 'inspector-session')
                }
              >
                <Copy aria-hidden="true" className="size-icon-sm" />
              </Button>
            </dd>
            <dt className="text-fg-subtle">
              {t('memory.workspace.messageId')}
            </dt>
            <dd className="font-mono break-all">{message.message_id}</dd>
            {message.source_id !== undefined && (
              <>
                <dt className="text-fg-subtle">
                  {t('memory.workspace.sourceMessageId')}
                </dt>
                <dd className="font-mono break-all">{message.source_id}</dd>
              </>
            )}
          </dl>
          {query.isSuccess && !withdrawn && (
            <pre className="max-h-64 overflow-auto rounded-radius-md bg-sunken p-space-sm text-xs break-words whitespace-pre-wrap">
              {content}
            </pre>
          )}
          {query.isSuccess && !withdrawn && vector && (
            <pre className="max-h-32 overflow-auto rounded-radius-md bg-sunken p-space-sm text-xs break-all whitespace-pre-wrap text-fg-muted">
              {Array.isArray(vector) ? JSON.stringify(vector) : vector}
            </pre>
          )}
        </MemoryDisclosure>
      </div>
    </div>
  )
}
