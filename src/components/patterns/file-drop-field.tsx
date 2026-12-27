import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { CircleAlert, FolderOpen, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropzoneArea } from '@/components/ui/file-uploader/dropzone-area'
import { FileCard } from '@/components/ui/file-uploader/file-card'
import type { FileUploaderTexts } from '@/components/ui/file-uploader/types'
import { formatBytes } from '@/lib/utils'

export interface FileDropFieldProps {
  label: string
  /** The chosen file, or everything inside the chosen folder. */
  files: File[]
  onChange: (files: File[]) => void
  folder?: boolean
  /** File endings by media type, e.g. `{ 'application/json': ['.json'] }`. */
  accept?: Record<string, string[]>
  /** Bytes; of one file, also inside a folder. */
  maxSize: number
  /** Under the drop area's title: what belongs here. */
  description: string
  /** Good to know about the chosen file. */
  note?: ReactNode
  /** The owner's objection, e.g. to the contents, or that nothing is chosen. */
  error?: string
  /** The owner's rules, asked before the choice is taken. */
  check?: (files: File[]) => string | undefined
  disabled?: boolean
}

/** Where a file lies in the folder it came with, however it was handed over. */
const pathOf = (file: File) => {
  const dropped = 'path' in file ? String(file.path) : ''
  return file.webkitRelativePath || dropped.replace(/^\.?\//, '')
}

/** A dropped file does not say where it was; a chosen one does. Make both. */
function withFolderPath(file: File) {
  const path = pathOf(file)
  if (path !== file.webkitRelativePath)
    Object.defineProperty(file, 'webkitRelativePath', { value: path })
  return file
}

const hasFiles = (event: DragEvent) =>
  Boolean(event.dataTransfer?.types.includes('Files'))

/**
 * Hands a file dropped anywhere on the page to the drop area, which reads it
 * as if it had landed there. Nothing else can want it: a dialog is open.
 */
function useDropAnywhere(disabled: boolean) {
  const field = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (disabled) return
    const areaOf = (event: DragEvent) => {
      const area = field.current?.querySelector('[data-slot="dropzone"]')
      const inside =
        event.target instanceof Node && area?.contains(event.target)
      return hasFiles(event) && !inside ? area : undefined
    }
    const allow = (event: DragEvent) => {
      if (areaOf(event)) event.preventDefault()
    }
    const forward = (event: DragEvent) => {
      const area = areaOf(event)
      if (!area) return
      event.preventDefault()
      area.dispatchEvent(
        new DragEvent('drop', {
          bubbles: true,
          cancelable: true,
          dataTransfer: event.dataTransfer,
        }),
      )
    }
    window.addEventListener('dragover', allow)
    window.addEventListener('drop', forward)
    return () => {
      window.removeEventListener('dragover', allow)
      window.removeEventListener('drop', forward)
    }
  }, [disabled])
  return field
}

/**
 * One file, or one folder, for a create or import dialog: dropped anywhere on
 * the dialog or chosen, checked before anything is sent, and replaced by
 * dropping another. What is wrong with a choice is said below it, and the
 * file that was there before stays.
 */
export function FileDropField({
  label,
  files,
  onChange,
  folder = false,
  accept,
  maxSize,
  description,
  note,
  error,
  check,
  disabled = false,
}: FileDropFieldProps) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const field = useDropAnywhere(disabled)
  const folderInput = useRef<HTMLInputElement>(null)
  const [refused, setRefused] = useState('')
  const message = refused || error
  const chosen = files.length > 0
  const folderName = folder && chosen ? pathOf(files[0]).split('/')[0] : ''
  const endings = [...new Set(Object.values(accept ?? {}).flat())]

  const problemWith = (next: File[]) => {
    if (folder) {
      if (!next.every((file) => pathOf(file).includes('/')))
        return t('common.fileDrop.notFolder')
      if (new Set(next.map((file) => pathOf(file).split('/')[0])).size > 1)
        return t('common.fileDrop.oneFolder')
    } else {
      if (next.length > 1) return t('common.fileDrop.one')
      const name = next[0].name.toLowerCase()
      if (accept && !endings.some((ending) => name.endsWith(ending)))
        return t('common.fileDrop.type', {
          types: new Intl.ListFormat(i18n.language, {
            type: 'disjunction',
          }).format(endings.map((ending) => ending.slice(1).toUpperCase())),
        })
      if (!next[0].size) return t('common.fileDrop.empty')
    }
    const large = next.find((file) => file.size > maxSize)
    if (large)
      return t('common.fileDrop.size', {
        name: large.name,
        size: formatBytes(maxSize),
      })
    return check?.(next)
  }
  const take = (next: File[]) => {
    if (!next.length) return
    const problem = problemWith(next)
    setRefused(problem ?? '')
    if (!problem) onChange(next)
  }
  const remove = () => {
    setRefused('')
    onChange([])
  }

  const texts = {
    dropActiveTitle: t('common.fileDrop.release'),
    fileDropTitle: t('common.fileDrop.title'),
    folderDropTitle: t('common.fileDrop.folderTitle'),
    fileDropDescription: description,
    folderDropDescription: description,
    selectFile: t('common.fileDrop.choose'),
    selectFolder: t('common.fileDrop.chooseFolder'),
  }

  return (
    <div
      ref={field}
      role="group"
      aria-labelledby={`${id}-label`}
      aria-describedby={message ? `${id}-message` : undefined}
      // A refused replacement is no problem of the file that stays.
      data-invalid={Boolean(error || (refused && !chosen))}
      className="flex min-w-0 flex-col gap-space-sm"
    >
      <span id={`${id}-label`} className="text-sm font-medium text-fg">
        {label}
      </span>
      {!chosen ? null : folder ? (
        <div className="flex animate-in items-center gap-3 rounded-radius-lg border border-line-subtle bg-sunken p-3 duration-(--motion-panel) fade-in slide-in-from-top-1 motion-reduce:animate-none">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-radius-md bg-avatar-2-bg text-avatar-2-fg">
            <FolderOpen className="size-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-fg">
              {folderName}
            </span>
            <span className="text-xs text-fg-subtle tabular-nums">
              {t('common.fileDrop.files', { count: files.length })}
              {' · '}
              {formatBytes(files.reduce((sum, file) => sum + file.size, 0))}
            </span>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="text-fg-subtle"
            disabled={disabled}
            aria-label={`${t('common.fileDrop.remove')} ${folderName}`}
            onClick={remove}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
      ) : (
        <FileCard
          file={files[0]}
          index={0}
          onRemove={remove}
          texts={
            { removeFile: t('common.fileDrop.remove') } as FileUploaderTexts
          }
        />
      )}
      {chosen && note ? <p className="text-xs text-fg-muted">{note}</p> : null}
      <DropzoneArea
        mode={folder ? 'folder' : 'files'}
        folderDrop
        onDrop={(accepted, rejected) => {
          const next = [...accepted, ...rejected.map(({ file }) => file)]
          take(folder ? next.map(withFolderPath) : next)
        }}
        onFolderClick={() => folderInput.current?.click()}
        accept={accept}
        maxSize={maxSize}
        maxFiles={folder ? 0 : 1}
        multiple={folder}
        isDisabled={disabled}
        folded={chosen}
        foldedTitle={t(
          folder ? 'common.fileDrop.replaceFolder' : 'common.fileDrop.replace',
        )}
        foldedHint={t('common.fileDrop.replaceHint')}
        dropzoneHeight="min-h-44"
        maxFileCount={1}
        texts={texts}
      />
      {folder ? (
        <input
          ref={folderInput}
          type="file"
          className="hidden"
          multiple
          webkitdirectory=""
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            take([...(event.target.files ?? [])])
            // The same folder can be chosen again after it was put right.
            event.target.value = ''
          }}
        />
      ) : null}
      {message ? (
        <p
          id={`${id}-message`}
          role="alert"
          className="flex items-center gap-space-xs text-sm text-danger-fg"
        >
          <CircleAlert className="size-icon-sm shrink-0" aria-hidden="true" />
          {message}
        </p>
      ) : null}
    </div>
  )
}
