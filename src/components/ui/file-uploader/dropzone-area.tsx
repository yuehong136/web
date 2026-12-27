import { memo, useLayoutEffect, useRef, useState } from 'react'
import Dropzone, {
  type DropEvent,
  type DropzoneProps,
  type FileRejection,
} from 'react-dropzone'
import { useTranslation } from 'react-i18next'
import { FolderUp, Plus, Upload } from 'lucide-react'
import { cn, formatBytes } from '@/lib/utils'
import { Button } from '../button'
import { DropzoneArt, type DropzoneState } from './dropzone-art'
import type { FileUploaderTexts, UploadMode } from './types'
import './dropzone.css'

interface DropzoneAreaProps {
  mode: UploadMode
  onDrop: (
    accepted: File[],
    rejected: FileRejection[],
    event: DropEvent,
  ) => void
  onFolderClick?: () => void
  /** In folder mode: take dropped folders too, not only a chosen one. */
  folderDrop?: boolean
  accept?: DropzoneProps['accept']
  maxSize: number
  maxFiles: number
  multiple: boolean
  isDisabled: boolean
  /** There is a list to lead with: fold into a row that adds more. */
  folded: boolean
  /** The row's words where another file takes the place of the first. */
  foldedTitle?: React.ReactNode
  foldedHint?: React.ReactNode
  dropzoneHeight: string
  title?: React.ReactNode
  description?: React.ReactNode
  className?: string
  maxFileCount: number
  texts: Pick<
    FileUploaderTexts,
    | 'dropActiveTitle'
    | 'fileDropTitle'
    | 'folderDropTitle'
    | 'fileDropDescription'
    | 'folderDropDescription'
    | 'selectFile'
    | 'selectFolder'
  >
}

const areaTone: Record<DropzoneState, string> = {
  idle: 'border-line-strong hover:border-accent-line hover:bg-fill-hover',
  ready: 'border-accent-line bg-accent-soft',
  over: 'border-solid border-accent-solid bg-accent-soft ring-4 ring-accent-soft',
  rejected: 'border-danger-line bg-danger-soft',
}

const draggedFileCount = (event: React.DragEvent) =>
  Array.from(event.dataTransfer?.items ?? []).filter(
    (item) => item.kind === 'file',
  ).length

export const DropzoneArea = memo(function DropzoneArea({
  mode,
  onDrop,
  onFolderClick,
  folderDrop = false,
  accept,
  maxSize,
  maxFiles,
  multiple,
  isDisabled,
  folded,
  foldedTitle,
  foldedHint,
  dropzoneHeight,
  title,
  description,
  className,
  maxFileCount,
  texts,
}: DropzoneAreaProps) {
  const { t } = useTranslation()
  const isFolderMode = mode === 'folder'
  const noDrag = isFolderMode && !folderDrop
  const [dragged, setDragged] = useState(0)
  const areaRef = useRef<HTMLDivElement>(null)
  const rowRef = useRef<HTMLButtonElement>(null)
  const restingTitle = isFolderMode
    ? texts.folderDropTitle
    : title || texts.fileDropTitle
  const restingDescription = isFolderMode
    ? texts.folderDropDescription
    : description || texts.fileDropDescription

  // The button that chose the files goes away with the area around it.
  useLayoutEffect(() => {
    const [from, to] = folded
      ? [areaRef.current, rowRef.current]
      : [rowRef.current, areaRef.current?.querySelector('button')]
    if (from?.contains(document.activeElement)) to?.focus()
  }, [folded])

  return (
    <Dropzone
      onDrop={onDrop}
      accept={isFolderMode ? undefined : accept}
      maxSize={maxSize}
      maxFiles={maxFiles}
      multiple={multiple}
      disabled={isDisabled}
      noClick={isFolderMode}
      noDrag={noDrag}
      // The button inside is the keyboard's way in.
      noKeyboard
    >
      {({
        getRootProps,
        getInputProps,
        isDragActive,
        isDragGlobal,
        dragFileRejections,
      }) => {
        // A drop keeps what fits and reports the rest, so only a drag with
        // nothing to keep is refused.
        const refused = dragFileRejections.length
        const count = Math.max(dragged - refused, 0)
        const state: DropzoneState =
          noDrag || isDisabled
            ? 'idle'
            : isDragActive && refused > 0 && count === 0
              ? 'rejected'
              : isDragActive
                ? 'over'
                : isDragGlobal
                  ? 'ready'
                  : 'idle'
        // Files on their way deserve the full target again.
        const open = !folded || state !== 'idle'
        return (
          <div
            {...getRootProps({
              onDragEnter: (event) => setDragged(draggedFileCount(event)),
              ...(isFolderMode && {
                onClick: (event) => {
                  event.stopPropagation()
                  onFolderClick?.()
                },
              }),
            })}
            data-slot="dropzone"
            data-state={state}
            className={cn(
              'dropzone group relative cursor-pointer overflow-hidden rounded-radius-xl border border-dashed',
              areaTone[state],
              isDisabled && 'pointer-events-none cursor-not-allowed opacity-50',
              className,
            )}
          >
            {!isFolderMode && (
              <input
                {...getInputProps({
                  'aria-label': t('common.fileUploader.addMore'),
                })}
              />
            )}

            <div ref={areaRef} inert={!open} className="dropzone-view">
              <div>
                <div
                  className={cn(
                    'dropzone-body flex flex-col items-center justify-center gap-space-base px-space-lg py-space-xl text-center',
                    dropzoneHeight,
                  )}
                >
                  <DropzoneArt mode={mode} state={state} count={count} />
                  <div className="flex flex-col gap-space-xs">
                    <p
                      className={cn(
                        'text-base font-semibold transition-colors duration-(--motion-panel)',
                        state === 'rejected'
                          ? 'text-danger-fg'
                          : state === 'idle'
                            ? 'text-fg'
                            : 'text-accent-fg',
                      )}
                    >
                      {state === 'rejected'
                        ? t('common.fileUploader.rejected')
                        : state === 'over'
                          ? count
                            ? t('common.fileUploader.dropCount', { count })
                            : texts.dropActiveTitle
                          : restingTitle}
                    </p>
                    <p className="max-w-md text-sm leading-relaxed text-fg-subtle">
                      {restingDescription ||
                        t('common.fileUploader.limit', {
                          size: formatBytes(maxSize),
                          count: maxFileCount,
                        })}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isDisabled}
                    className={cn(
                      'transition-opacity duration-(--motion-fast)',
                      state !== 'idle' && 'opacity-0',
                    )}
                  >
                    {isFolderMode ? <FolderUp /> : <Upload />}
                    {isFolderMode ? texts.selectFolder : texts.selectFile}
                  </Button>
                </div>
              </div>
            </div>

            <div inert={open} className="dropzone-view">
              <div>
                <button
                  ref={rowRef}
                  type="button"
                  disabled={isDisabled}
                  className="flex min-h-[var(--control-height-lg)] w-full cursor-pointer items-center gap-space-sm rounded-radius-xl px-space-md text-start text-sm focus-ring-inset"
                >
                  <Plus
                    aria-hidden="true"
                    className="size-icon-sm shrink-0 text-fg-muted transition-colors group-hover:text-accent-fg"
                  />
                  <span className="shrink-0 font-medium text-fg">
                    {foldedTitle ??
                      t(
                        isFolderMode
                          ? 'common.fileUploader.addFolder'
                          : 'common.fileUploader.addMore',
                      )}
                  </span>
                  {!noDrag && (
                    <span className="hidden min-w-0 truncate text-fg-subtle sm:inline">
                      {foldedHint ?? t('common.fileUploader.addMoreHint')}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>
        )
      }}
    </Dropzone>
  )
})
