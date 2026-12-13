import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { Plus, RotateCcw, Upload, X } from 'lucide-react'
import { FileKindTile } from '@/components/patterns/file-kind-tile'
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
} from '@/components/ui/attachment'
import { Button } from '@/components/ui/button'
import type { UploadFile } from '@/config/chat'
import { cn } from '@/lib/utils'

export interface PromptInputAttachmentsLabels {
  title: string
  close: string
  /** The empty tray's call to action, and the "add more" button. */
  pick: string
  /** The empty tray while files are dragged over the page. */
  release: string
  /** Count and size limits under the call to action. */
  limits: string
  remove: (name: string) => string
  retry: (name: string) => string
}

export interface PromptInputAttachmentsProps {
  files: UploadFile[]
  /** One status line per file: progress, ready (type, size) or failed. */
  describe: (file: UploadFile) => string
  labels: PromptInputAttachmentsLabels
  maxCount: number
  /** Called once per picked file; the caller checks size and uploads. */
  onUpload: (file: File) => void
  onRemove: (uid: string) => void
  onRetry?: (uid: string) => void
  onClose: () => void
  /** Return to the first retry action when reopening a tray with failed uploads. */
  focusFailedOnOpen?: boolean
  /** Files are being dragged over the page: the tray invites the drop. */
  dragging?: boolean
  /** Extra content after the files, e.g. a hint. */
  footer?: ReactNode
  className?: string
}

/**
 * The attachment tray inside a prompt input: pick, drop or paste files; each
 * file shows its kind, name and upload status and can be retried or removed.
 * Requests and file state belong to the caller.
 */
export function PromptInputAttachments({
  files,
  describe,
  labels,
  maxCount,
  onUpload,
  onRemove,
  onRetry,
  onClose,
  focusFailedOnOpen,
  dragging = false,
  footer,
  className,
}: PromptInputAttachmentsProps) {
  const picker = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const emptyPicker = useRef<HTMLButtonElement>(null)
  const focusRetry = useRef(focusFailedOnOpen)
  useLayoutEffect(() => {
    if (focusRetry.current)
      list.current
        ?.querySelector<HTMLButtonElement>('[data-status="error"] button')
        ?.focus()
  }, [])
  const prefix = useId()
  const pendingFocus = useRef<{ trigger: HTMLElement; index: number } | null>(
    null,
  )

  // Retry appends a new upload. Restore focus only if the initiating button
  // disappeared and the user hasn't already moved somewhere else.
  useLayoutEffect(() => {
    const pending = pendingFocus.current
    pendingFocus.current = null
    if (!pending || pending.trigger.isConnected) return
    const doc = pending.trigger.ownerDocument
    if (doc.activeElement !== doc.body) return
    const actions = list.current?.querySelectorAll<HTMLButtonElement>(
      '[data-slot=attachment-action]',
    )
    const target =
      actions?.[Math.min(pending.index, actions.length - 1)] ??
      picker.current?.form?.querySelector<HTMLTextAreaElement>(
        'textarea.prompt-input-textarea:not(:disabled)',
      ) ??
      emptyPicker.current
    target?.focus()
  }, [files])

  function retainFocus(trigger: HTMLElement, index: number) {
    if (trigger === trigger.ownerDocument.activeElement) {
      pendingFocus.current = { trigger, index }
    }
  }

  const room = Math.max(0, maxCount - files.length)
  const pick = () => picker.current?.click()
  return (
    <section
      aria-label={labels.title}
      data-prompt-attachments
      data-dragging={dragging || undefined}
      className={cn(
        'rounded-radius-lg border border-line-subtle bg-sunken transition-colors duration-(--motion-fast) motion-reduce:transition-none',
        dragging && 'border-line-focus bg-accent-soft',
        className,
      )}
    >
      <header className="flex items-center gap-space-sm border-b border-line-subtle px-space-base py-space-xs">
        <Upload aria-hidden="true" className="size-icon-sm text-accent-fg" />
        <span className="flex-1 text-sm font-medium text-fg">
          {labels.title}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={labels.close}
          onClick={onClose}
        >
          <X aria-hidden="true" className="size-icon-sm" />
        </Button>
      </header>
      {files.length > 0 ? (
        <AttachmentGroup ref={list}>
          {files.map((file, index) => {
            const status = describe(file)
            const nameId = `${prefix}-name-${index}`
            const statusId = `${prefix}-status-${index}`
            const percent = Math.round(file.percent ?? 0)
            const text = (
              <span className="block min-w-0 flex-1">
                <AttachmentTitle
                  id={nameId}
                  title={file.name}
                  className={
                    file.status === 'uploading' ? 'text-shimmer' : undefined
                  }
                >
                  {file.name}
                </AttachmentTitle>
                <AttachmentDescription
                  id={statusId}
                  title={status}
                  className={
                    file.status === 'error' ? 'text-danger-fg' : undefined
                  }
                >
                  {status}
                </AttachmentDescription>
              </span>
            )
            return (
              <li
                key={file.uid}
                data-status={file.status}
                aria-labelledby={nameId}
                aria-describedby={statusId}
                className="w-64 max-w-full shrink-0 snap-start"
              >
                <Attachment state={file.status}>
                  <AttachmentMedia>
                    <FileKindTile
                      name={file.response?.name ?? file.name}
                      size="lg"
                      className="size-full"
                    />
                  </AttachmentMedia>
                  <AttachmentContent>
                    {file.status === 'error' && onRetry ? (
                      <button
                        type="button"
                        aria-label={labels.retry(file.name)}
                        aria-describedby={statusId}
                        onClick={(event) => {
                          retainFocus(event.currentTarget, files.length - 1)
                          onRetry(file.uid)
                        }}
                        className="flex w-full min-w-0 cursor-pointer items-center gap-space-sm rounded-radius-md text-start focus-ring hover:bg-fill-hover"
                      >
                        {text}
                        <RotateCcw
                          aria-hidden="true"
                          className="size-icon-sm shrink-0 text-danger-fg"
                        />
                      </button>
                    ) : (
                      text
                    )}
                  </AttachmentContent>
                  {file.status === 'uploading' && (
                    <span className="absolute inset-x-space-sm bottom-0 h-0.5 overflow-hidden rounded-radius-full">
                      <progress
                        max={100}
                        value={percent}
                        aria-labelledby={nameId}
                        aria-valuetext={status}
                        className="block h-full w-full accent-line-focus"
                      />
                    </span>
                  )}
                  <AttachmentActions>
                    <AttachmentAction
                      type="button"
                      aria-label={labels.remove(file.name)}
                      aria-describedby={statusId}
                      onKeyDown={(event) => {
                        if (event.repeat && event.key === 'Enter')
                          event.preventDefault()
                      }}
                      onClick={(event) => {
                        retainFocus(event.currentTarget, index)
                        onRemove(file.uid)
                      }}
                    >
                      <X aria-hidden="true" className="size-icon-sm" />
                    </AttachmentAction>
                  </AttachmentActions>
                </Attachment>
              </li>
            )
          })}
          {room > 0 && (
            <li className="shrink-0 snap-start">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={labels.pick}
                title={labels.pick}
                onClick={pick}
              >
                <Plus aria-hidden="true" className="size-icon-sm" />
              </Button>
            </li>
          )}
        </AttachmentGroup>
      ) : (
        <button
          ref={emptyPicker}
          type="button"
          onClick={pick}
          className="flex w-full flex-col items-center px-space-base py-space-lg text-center outline-hidden focus-visible:ring-2 focus-visible:ring-line-focus focus-visible:ring-inset"
        >
          <span
            className={cn(
              'mb-space-sm grid size-icon-2xl place-items-center rounded-radius-lg',
              dragging
                ? 'bg-accent-soft text-line-focus'
                : 'bg-surface text-fg-subtle',
            )}
          >
            <Upload aria-hidden="true" className="size-icon-md" />
          </span>
          <span className="text-sm font-medium text-fg">
            {dragging ? labels.release : labels.pick}
          </span>
          <span className="mt-space-xs block text-xs text-fg-subtle">
            {labels.limits}
          </span>
        </button>
      )}
      {footer}
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const picked = Array.from(event.currentTarget.files ?? []).slice(
            0,
            room,
          )
          for (const file of picked) onUpload(file)
          // The same file can be picked again after it was removed.
          event.currentTarget.value = ''
        }}
      />
    </section>
  )
}
