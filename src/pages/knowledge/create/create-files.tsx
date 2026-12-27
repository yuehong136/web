import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FileUploader, type UploadFile } from '@/components/ui/file-uploader'
import { UploadDock } from '../uploads/load'
import { RejectedFiles } from '../uploads/rejected-files'
import {
  checkFiles,
  readDrop,
  UPLOAD_MAX_COUNT,
  UPLOAD_MAX_SIZE,
  type RejectedFile,
} from '../uploads/upload-rules'
import { usePageDrop } from '../uploads/use-page-drop'

let dropped = 0

const release = (files: readonly UploadFile[]) => {
  for (const { preview } of files) if (preview) URL.revokeObjectURL(preview)
}

/**
 * The files a new knowledge base starts with: chosen, or dropped anywhere on
 * the page. They are uploaded once it exists.
 */
export function CreateFiles({
  files,
  onChange,
  onRejected,
  disabled,
}: {
  files: UploadFile[]
  onChange: (files: UploadFile[]) => void
  /** What was left out. The page may be gone by the time a folder is read. */
  onRejected?: (files: RejectedFile[]) => void
  disabled: boolean
}) {
  const { t } = useTranslation()
  const [rejected, setRejected] = useState<RejectedFile[]>([])
  const change = (next: UploadFile[]) => {
    // Taking a file off the list, or clearing it, settles the report too.
    if (next.length < files.length) setRejected([])
    onChange(next)
  }

  const report = useCallback(
    (left: RejectedFile[]) => {
      setRejected(left)
      onRejected?.(left)
    },
    [onRejected],
  )
  const check = useCallback(
    (chosen: File[], listed: UploadFile[], event?: { type: string }) => {
      // Left to the page: the area lets go of a folder it is still reading
      // when something else is dropped, or when this page is left.
      if (event?.type === 'drop') return []
      const result = checkFiles(chosen, listed)
      report(result.rejected)
      return result.accepted
    },
    [report],
  )

  // Reading a folder takes a while: its files join the list as it is by then,
  // and get no preview when that has gone with the page.
  const open = useRef(false)
  const latest = useRef({ files, onChange })
  useEffect(() => {
    latest.current = { files, onChange }
  }, [files, onChange])

  usePageDrop((transfer) => {
    if (disabled) return
    void readDrop(transfer).then((drop) => {
      const { files: staged, onChange: stage } = latest.current
      const result = checkFiles(drop.files, staged)
      report([...drop.rejected, ...result.rejected])
      if (result.accepted.length)
        stage([
          ...staged,
          ...result.accepted.map((file) =>
            Object.assign(file, {
              preview:
                open.current && file.type.startsWith('image/')
                  ? URL.createObjectURL(file)
                  : undefined,
              status: 'pending' as const,
              uid: `drop-${++dropped}`,
            }),
          ),
        ])
    })
  })

  // What shows the uploads on the next page.
  const any = files.length > 0
  useEffect(() => {
    if (any) void UploadDock.preload()
  }, [any])

  // Nothing else would let go of the previews of images.
  const listed = useRef(files)
  useEffect(() => {
    release(listed.current.filter((file) => !files.includes(file)))
    listed.current = files
  }, [files])
  useEffect(() => {
    open.current = true
    return () => {
      open.current = false
      release(listed.current)
    }
  }, [])

  return (
    <fieldset
      aria-label={t('knowledge.create.files.label')}
      className="min-w-0 space-y-space-sm"
    >
      <FileUploader
        value={files}
        onValueChange={change}
        checkFiles={check}
        maxSize={UPLOAD_MAX_SIZE}
        maxFileCount={UPLOAD_MAX_COUNT}
        enableFolderUpload={false}
        disabled={disabled}
        compact
        dropzoneHeight="min-h-40"
        listMaxHeight="max-h-60"
        texts={{
          dropActiveTitle: t('knowledge.create.files.drop'),
          fileDropTitle: t('knowledge.create.files.title'),
          fileDropDescription: t('knowledge.create.files.description', {
            limit: UPLOAD_MAX_COUNT,
          }),
          selectFile: t('knowledge.documents.upload.selectFile'),
          selectedFiles: (count, limit) => (
            <>
              {t('knowledge.documents.upload.selectedFiles', { count })}
              <span className="text-fg-subtle"> / {limit}</span>
            </>
          ),
          clearAll: t('knowledge.documents.upload.clearAll'),
          totalSize: t('knowledge.documents.upload.totalSize'),
          remainingFiles: (count) =>
            t('knowledge.documents.upload.remainingFiles', { count }),
          removeFile: t('knowledge.documents.upload.removeFile'),
        }}
      />
      {rejected.length > 0 && (
        <div
          role="alert"
          className="scroll-area max-h-40 overflow-y-auto rounded-radius-lg bg-warning-soft p-space-md"
        >
          <RejectedFiles files={rejected} />
        </div>
      )}
    </fieldset>
  )
}
