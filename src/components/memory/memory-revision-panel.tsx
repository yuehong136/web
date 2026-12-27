import { useEffect, useLayoutEffect, useState } from 'react'
import { v4 as uuid } from 'uuid'
import { useTranslation } from 'react-i18next'
import { memoryAPI } from '@/api/memory'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Alert } from '@/components/ui/alert'
import {
  PageErrorState,
  PageLoadingState,
} from '@/components/patterns/page-states'
import {
  editableMemoryId,
  isKnownMemoryRejection,
  memoryCommandErrorKey,
  useManagedEntry,
  useMemoryCapabilities,
  useMemoryCommand,
  useMemoryRevisionHistory,
} from '@/hooks/use-memory-revisions'
import type { MemoryMessage } from '@/types/memory'
import type {
  MemoryEntry,
  MemoryRevision,
  MemoryRevisionCommand,
  MemoryRevisionPreview,
} from '@/types/memory-revisions'
import type { MemoryEdit } from '@/hooks/use-memory-edit'
import { MemoryAdoptionConfirmation } from './memory-adoption-confirmation'
import { MemoryDisclosure } from './memory-disclosure'
import { MemoryOperationPanel } from './memory-operation-panel'
import { MemoryVerificationPanel } from './memory-verification-panel'
import { MemorySourcePanel } from './memory-source-panel'

export function MemoryRevisionPanel({
  memoryId,
  message,
  edit,
  onDirtyChange,
}: {
  memoryId: string
  message: MemoryMessage
  /** Saves a former version as the current one; without it history only reads. */
  edit?: MemoryEdit
  /** Something was typed step by step and is not sent yet. */
  onDirtyChange?: (dirty: boolean) => void
}) {
  const { t } = useTranslation()
  const capabilities = useMemoryCapabilities(memoryId)
  const id = editableMemoryId(message.message_id)
  const supported = capabilities.data?.revisions?.supported === true
  const entry = useManagedEntry(
    memoryId,
    id ?? '',
    supported && !!id && message.message_type !== 'raw',
  )
  const [confirmed, setConfirmed] = useState(false)
  const [operationId, setOperationId] = useState('')
  const adopt = useMemoryCommand(memoryId, (op: string) =>
    memoryAPI.revision.adoptEntry(memoryId, op, id!),
  )
  if (capabilities.isPending) return <PageLoadingState />
  // A later read may fail: what is being typed below must outlive that.
  if (capabilities.isError && !capabilities.data)
    return (
      <PageErrorState
        description={t('memory.revisions.capabilitiesFailed')}
        onRetry={() => capabilities.refetch()}
      />
    )
  if (!supported) return null
  if (!id)
    return <Alert variant="warning">{t('memory.revisions.unsafeId')}</Alert>
  if (message.message_type === 'raw')
    return <MemorySourcePanel memoryId={memoryId} sourceId={id} />
  if (entry.isPending) return <PageLoadingState />
  if (entry.isError && !entry.data)
    return <PageErrorState onRetry={() => entry.refetch()} />
  const refresh = () => {
    void entry.refetch()
    void capabilities.refetch()
  }
  if (entry.data)
    return (
      <MemoryRevisionEditor
        key={entry.data.entry_id}
        memoryId={memoryId}
        entry={entry.data}
        maxReasonChars={capabilities.data?.revisions?.max_reason_chars ?? 1024}
        verifiable={capabilities.data?.verification?.supported === true}
        edit={edit}
        onDirtyChange={onDirtyChange}
        onRefresh={refresh}
      />
    )
  return (
    <section className="space-y-space-base border-t border-line-subtle py-space-base">
      <h3 className="text-sm font-medium">{t('memory.revisions.title')}</h3>
      <p className="text-sm text-fg-muted">
        {t('memory.revisions.adoptDescription')}
      </p>
      <MemoryAdoptionConfirmation
        capabilities={capabilities.data}
        managed={capabilities.data?.revisions?.managed === true}
        checked={confirmed}
        onCheckedChange={setConfirmed}
      />
      <Button
        disabled={!confirmed || adopt.isPending || !!operationId}
        onClick={async () => {
          const op = `memory-${uuid()}`
          setOperationId(op)
          try {
            await adopt.mutateAsync(op)
            refresh()
          } catch (error) {
            if (isKnownMemoryRejection(error)) {
              setOperationId('')
              setConfirmed(false)
            }
            refresh()
          }
        }}
      >
        {t('memory.revisions.adopt')}
      </Button>
      {adopt.isError && (
        <p role="alert" className="text-sm text-danger-fg">
          {t(memoryCommandErrorKey(adopt.error))}
        </p>
      )}
      {operationId && (
        <MemoryOperationPanel
          memoryId={memoryId}
          operationId={operationId}
          onRefresh={refresh}
        />
      )}
    </section>
  )
}

function MemoryRevisionEditor({
  memoryId,
  entry,
  maxReasonChars,
  verifiable,
  edit,
  onDirtyChange,
  onRefresh,
}: {
  memoryId: string
  entry: MemoryEntry
  maxReasonChars: number
  verifiable: boolean
  edit?: MemoryEdit
  onDirtyChange?: (dirty: boolean) => void
  onRefresh: () => void
}) {
  const { t } = useTranslation()
  // Until something is typed the field follows the current version.
  const [typed, setTyped] = useState<string | null>(null)
  const content = typed ?? entry.current.content ?? ''
  const [reason, setReason] = useState('')
  const [mode, setMode] = useState<'content' | 'patch'>('content')
  const [oldText, setOldText] = useState('')
  const [newText, setNewText] = useState('')
  const [preview, setPreview] = useState<MemoryRevisionPreview | null>(null)
  const [previewReason, setPreviewReason] = useState('')
  const [operationId, setOperationId] = useState('')
  const [cursor, setCursor] = useState<string>()
  const history = useMemoryRevisionHistory(memoryId, entry.entry_id, cursor)
  // The version that waits for an answer about the text still being typed.
  const [asked, setAsked] = useState<MemoryRevision | null>(null)
  const restore = async ({ content, revision }: MemoryRevision) => {
    const reason = t('memory.edit.restoreReason', { revision })
    // A refused restore leaves what was typed where it is.
    if (await edit?.save(content!, reason, 'restore')) edit?.setDraft(null)
  }
  // Versions mostly share their sources: each is listed once, those of the
  // current version without waiting for the history.
  const sources = [
    ...new Set(
      [entry.current, ...(history.data?.revisions ?? [])].flatMap((revision) =>
        revision.sources.map((source) => source.source_id),
      ),
    ),
  ]
  const command = useMemoryCommand(memoryId, (input: MemoryRevisionCommand) =>
    memoryAPI.revision.revise(memoryId, entry.entry_id, input),
  )
  const valid =
    !!reason.trim() &&
    reason.length <= maxReasonChars &&
    new TextEncoder().encode(content).length <= 65535 &&
    (mode === 'content' ? !!content.trim() : !!oldText)
  const currentPreview =
    preview &&
    preview.expected_revision === entry.current_revision &&
    reason === previewReason
  const redacted = entry.current.redacted || entry.current.content === null
  const editable =
    entry.state === 'active' && entry.current.content !== null && !operationId
  // A draft until the service has it: until then it can still be refused.
  const dirty =
    !redacted &&
    (editable || command.isPending) &&
    (content !== entry.current.content || !!(oldText || newText || reason))
  // In time for the next key: Escape can follow the last letter at once.
  useLayoutEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange])
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange])
  const resetPreview = () => setPreview(null)
  const run = async (dryRun: boolean) => {
    const op = `memory-${uuid()}`
    if (!dryRun) setOperationId(op)
    try {
      const result = await command.mutateAsync({
        operation_id: op,
        expected_revision: entry.current_revision,
        ...(mode === 'content'
          ? { content }
          : { patch: { old_text: oldText, new_text: newText } }),
        reason,
        dry_run: dryRun,
      })
      if ('dry_run' in result && result.dry_run) {
        setPreview(result)
        setPreviewReason(reason)
      } else {
        setPreview(null)
        onRefresh()
      }
    } catch (error) {
      setPreview(null)
      if (isKnownMemoryRejection(error)) setOperationId('')
      onRefresh()
    }
  }
  return (
    <div>
      {!editable && !operationId && (
        <Alert variant="warning" className="mb-space-base">
          {t('memory.revisions.readOnly')}
        </Alert>
      )}
      <MemoryDisclosure title={t('memory.revisions.history')}>
        <p className="text-xs text-fg-muted">
          {t('memory.revisions.userAsserted')}
        </p>
        {history.isPending ? (
          <PageLoadingState />
        ) : history.isError ? (
          <PageErrorState onRetry={() => history.refetch()} />
        ) : (
          <>
            {history.data?.revisions.map((revision) => (
              <article
                key={revision.revision}
                className="space-y-space-sm border-b border-line-subtle pb-space-base"
              >
                <div className="flex min-h-8 flex-wrap items-center gap-space-sm">
                  <h4 className="flex-1 text-sm font-medium">
                    {t('memory.revisions.version', {
                      revision: revision.revision,
                    })}
                    <span className="font-normal text-fg-muted">
                      {' '}
                      ·{' '}
                      {revision.revision === entry.current_revision
                        ? t('memory.revisions.current')
                        : t(`memory.revisions.origins.${revision.origin}`, {
                            defaultValue: t('memory.revisions.origins.other'),
                          })}
                    </span>
                  </h4>
                  {edit &&
                    revision.revision !== entry.current_revision &&
                    revision.content !== null &&
                    !revision.redacted && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!edit.available || !editable}
                        onClick={() => {
                          if (edit.draft === null) void restore(revision)
                          else setAsked(revision)
                        }}
                      >
                        {t('memory.revisions.restore')}
                      </Button>
                    )}
                </div>
                <p className="text-sm break-words whitespace-pre-wrap">
                  {revision.redacted
                    ? t('memory.revisions.redacted')
                    : revision.content}
                </p>
              </article>
            ))}
            {(cursor || history.data?.next_cursor) && (
              <div className="flex gap-space-sm">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!cursor}
                  onClick={() => setCursor(undefined)}
                >
                  {t('memory.revisions.firstHistory')}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!history.data?.next_cursor}
                  onClick={() =>
                    setCursor(history.data?.next_cursor ?? undefined)
                  }
                >
                  {t('common.nextPage')}
                </Button>
              </div>
            )}
          </>
        )}
        {sources.map((sourceId) => (
          <MemorySourcePanel
            key={sourceId}
            memoryId={memoryId}
            sourceId={sourceId}
          />
        ))}
      </MemoryDisclosure>
      <ConfirmDialog
        open={!!asked}
        onOpenChange={(open) => {
          if (!open) setAsked(null)
        }}
        variant="destructive"
        title={t('memory.edit.replaceTitle')}
        description={t('memory.edit.replaceNote', {
          revision: asked?.revision,
        })}
        cancelLabel={t('memory.edit.keepEditing')}
        confirmLabel={t('memory.edit.replace')}
        onConfirm={() => {
          setAsked(null)
          void restore(asked!)
        }}
      />
      {verifiable && (
        <MemoryDisclosure title={t('memory.verification.title')}>
          <MemoryVerificationPanel
            memoryId={memoryId}
            entryId={entry.entry_id}
          />
        </MemoryDisclosure>
      )}
      <MemoryDisclosure title={t('memory.revisions.stepwise')}>
        <div className="flex items-start justify-between gap-space-sm">
          <p className="text-xs leading-relaxed text-fg-muted">
            {t('memory.revisions.stepwiseNote', {
              revision: entry.current_revision,
            })}
          </p>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              resetPreview()
              onRefresh()
            }}
          >
            {t('memory.revisions.refresh')}
          </Button>
        </div>
        {!redacted && (
          <>
            <div className="flex gap-space-sm">
              <Button
                size="sm"
                variant={mode === 'content' ? 'secondary' : 'ghost'}
                disabled={!editable}
                onClick={() => {
                  setMode('content')
                  resetPreview()
                }}
              >
                {t('memory.revisions.replace')}
              </Button>
              <Button
                size="sm"
                variant={mode === 'patch' ? 'secondary' : 'ghost'}
                disabled={!editable}
                onClick={() => {
                  setMode('patch')
                  resetPreview()
                }}
              >
                {t('memory.revisions.exactPatch')}
              </Button>
            </div>
            {mode === 'content' ? (
              <div className="space-y-space-xs">
                <Label htmlFor="revision-content">
                  {t('memory.revisions.content')}
                </Label>
                <Textarea
                  id="revision-content"
                  value={content}
                  disabled={!editable || command.isPending}
                  onChange={(event) => {
                    const { value } = event.target
                    setTyped(value === entry.current.content ? null : value)
                    resetPreview()
                  }}
                />
              </div>
            ) : (
              <>
                <div className="space-y-space-xs">
                  <Label htmlFor="revision-old">
                    {t('memory.revisions.oldText')}
                  </Label>
                  <Textarea
                    id="revision-old"
                    value={oldText}
                    disabled={!editable || command.isPending}
                    onChange={(event) => {
                      setOldText(event.target.value)
                      resetPreview()
                    }}
                  />
                </div>
                <div className="space-y-space-xs">
                  <Label htmlFor="revision-new">
                    {t('memory.revisions.newText')}
                  </Label>
                  <Textarea
                    id="revision-new"
                    value={newText}
                    disabled={!editable || command.isPending}
                    onChange={(event) => {
                      setNewText(event.target.value)
                      resetPreview()
                    }}
                  />
                </div>
              </>
            )}
            <div className="space-y-space-xs">
              <Label htmlFor="revision-reason">
                {t('memory.revisions.reason')}
              </Label>
              <Input
                id="revision-reason"
                value={reason}
                maxLength={maxReasonChars}
                disabled={!editable || command.isPending}
                onChange={(event) => {
                  setReason(event.target.value)
                  resetPreview()
                }}
              />
            </div>
            <div className="flex gap-space-sm">
              <Button
                variant="outline"
                disabled={!editable || !valid || command.isPending}
                onClick={() => run(true)}
              >
                {t('memory.revisions.preview')}
              </Button>
              <Button
                disabled={!editable || !currentPreview || command.isPending}
                onClick={() => run(false)}
              >
                {t('memory.revisions.submit')}
              </Button>
            </div>
          </>
        )}
        {command.isError && (
          <p role="alert" className="text-sm text-danger-fg">
            {t(memoryCommandErrorKey(command.error))}
          </p>
        )}
        {preview && !redacted && (
          <div className="space-y-space-sm rounded-radius-lg bg-sunken p-space-base">
            <h4 className="text-sm font-medium">
              {t('memory.revisions.previewTitle')}
            </h4>
            <p className="text-xs text-fg-muted">
              {t('memory.revisions.estimatedTokens', {
                count: preview.estimated_tokens,
              })}
            </p>
            <div className="space-y-space-xs">
              <h5 className="text-xs">{t('memory.revisions.before')}</h5>
              <p className="text-sm break-words whitespace-pre-wrap">
                {preview.diff.old_text}
              </p>
            </div>
            <div className="space-y-space-xs">
              <h5 className="text-xs">{t('memory.revisions.after')}</h5>
              <p className="text-sm break-words whitespace-pre-wrap">
                {preview.diff.new_text}
              </p>
            </div>
          </div>
        )}
      </MemoryDisclosure>
      {operationId && (
        <MemoryOperationPanel
          memoryId={memoryId}
          operationId={operationId}
          onRefresh={onRefresh}
        />
      )}
    </div>
  )
}
