import { useEffect, useId, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import type { MemoryEdit } from '@/hooks/use-memory-edit'
import type { MemoryEntry } from '@/types/memory-revisions'
import { MemoryOperationPanel } from './memory-operation-panel'

const MAX_BYTES = 65535

/** One memory as text to click into, change and save. A save can be undone. */
export function MemoryContentEditor({
  memoryId,
  entry,
  edit,
  onDirtyChange,
  onRefresh,
}: {
  memoryId: string
  entry: MemoryEntry
  edit: MemoryEdit
  onDirtyChange: (dirty: boolean) => void
  onRefresh: () => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const field = useRef<HTMLTextAreaElement>(null)
  const notice = useRef<HTMLParagraphElement>(null)
  const saved = entry.current.content ?? ''
  const { draft, setDraft } = edit
  const text = draft ?? saved
  const dirty = draft !== null && !edit.waiting
  const tooLong = new TextEncoder().encode(text).length > MAX_BYTES
  const canSave = dirty && edit.available && !tooLong && !!text.trim()
  // Read again while typing, somebody else's text arrives before any save.
  const conflict = dirty && (edit.moved || edit.problem === 'conflict')

  // In time for the next key: Escape can follow the last letter at once.
  useLayoutEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange])
  useEffect(() => () => onDirtyChange(false), [onDirtyChange])

  const submit = async () => {
    if (!canSave) return
    if (await edit.save(text, t('memory.edit.reason'))) field.current?.focus()
  }
  const undo = async () => {
    const { before } = edit.receipt!
    if (await edit.save(before, t('memory.edit.undoReason'), 'undo')) {
      setDraft(null)
      field.current?.focus()
    }
  }

  return (
    <div className="space-y-space-sm">
      <Textarea
        ref={field}
        aria-label={t('memory.edit.content')}
        aria-describedby={`${id}-status`}
        aria-invalid={tooLong || undefined}
        // The text itself is the editor: a frame appears when it is reached.
        className="-mx-space-sm field-sizing-content min-h-0 w-[calc(100%+2*var(--space-sm))] border-transparent bg-transparent px-space-sm text-base leading-relaxed hover:border-line-subtle disabled:opacity-100"
        value={text}
        readOnly={edit.saving || edit.waiting}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
          if (!event.ctrlKey && !event.metaKey) return
          event.preventDefault()
          // Below a long text the other version may never have been on screen.
          const { top = 0, bottom = 0 } =
            notice.current?.getBoundingClientRect() ?? {}
          if (top + bottom > 2 * window.innerHeight)
            notice.current!.scrollIntoView({ block: 'center' })
          else void submit()
        }}
      />
      {conflict && (
        <div className="space-y-space-xs rounded-radius-md bg-sunken p-space-sm text-sm">
          <p ref={notice} role="alert" className="text-warning-fg">
            {t('memory.edit.conflict')}
          </p>
          <p className="break-words whitespace-pre-wrap text-fg-muted">
            {saved}
          </p>
        </div>
      )}
      <div className="flex min-h-8 flex-wrap items-center gap-space-sm">
        <p
          id={`${id}-status`}
          role="status"
          className="flex min-w-0 flex-1 items-center gap-space-xs text-xs text-fg-subtle"
        >
          {tooLong ? (
            <span className="text-danger-fg">{t('memory.edit.tooLong')}</span>
          ) : edit.saving ? (
            t('memory.edit.saving')
          ) : edit.waiting ? (
            t('memory.edit.waiting')
          ) : edit.problem && !(dirty && edit.problem === 'conflict') ? (
            <span className="text-danger-fg">{t('memory.edit.failed')}</span>
          ) : dirty ? (
            t('memory.edit.unsaved')
          ) : edit.applied ? (
            <>
              <Check
                aria-hidden="true"
                className="size-icon-xs shrink-0 text-success-fg"
              />
              {t(
                edit.receipt?.kind === 'undo'
                  ? 'memory.edit.undone'
                  : edit.receipt?.kind === 'restore'
                    ? 'memory.edit.restored'
                    : 'memory.edit.saved',
              )}
            </>
          ) : (
            t('memory.edit.hint')
          )}
        </p>
        {dirty ? (
          <>
            <Button
              variant="ghost"
              size="sm"
              disabled={edit.saving}
              onClick={() => {
                setDraft(null)
                edit.dismissProblem()
                field.current?.focus()
              }}
            >
              {t('common.cancel')}
            </Button>
            <Button
              size="sm"
              disabled={!canSave}
              loading={edit.saving}
              onClick={() => void submit()}
            >
              {t('common.save')}
            </Button>
          </>
        ) : (
          edit.applied &&
          edit.receipt?.kind !== 'undo' && (
            <Button
              variant="ghost"
              size="sm"
              disabled={!edit.available}
              onClick={() => void undo()}
            >
              <Undo2 aria-hidden="true" className="size-icon-sm" />
              {t('memory.edit.undo')}
            </Button>
          )
        )}
      </div>
      {edit.unclear && edit.receipt && (
        <MemoryOperationPanel
          memoryId={memoryId}
          operationId={edit.receipt.operationId}
          onRefresh={onRefresh}
        />
      )}
    </div>
  )
}
