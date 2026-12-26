import { useCallback, useEffect, useRef, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import {
  Button,
  FileUploader,
  Switch,
  type UploadFile,
  type FileUploaderTexts,
} from '@/components/ui'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { RejectedFiles } from '../uploads/rejected-files'
import {
  checkFiles,
  UPLOAD_MAX_COUNT,
  UPLOAD_MAX_SIZE,
} from '../uploads/upload-rules'
import { pendingFiles, startUploads } from '../uploads/upload-store'
import type { UploadSelection } from './hooks/use-document-upload'
import { TableFileColumnConfig } from './table-file-column-config'
import {
  isTableFile,
  tableUploadOptions,
  type TableUploadConfig,
} from './table-upload-config'

interface DocumentUploadModalProps {
  onClose: () => void
  kbId: string
  isTableParser?: boolean
  /** Files dropped on the page, already checked. */
  initial?: UploadSelection
}

/**
 * Chooses files for a knowledge base. Starting hands them to the upload queue
 * and closes the dialog; the dock takes over from there.
 */
export function DocumentUploadModal({
  onClose,
  kbId,
  isTableParser = false,
  initial,
}: DocumentUploadModalProps) {
  const { t } = useTranslation()
  const [files, setFiles] = useState<UploadFile[]>(() =>
    (initial?.files ?? []).map((file, index) =>
      Object.assign(file, { status: 'pending' as const, uid: `drop-${index}` }),
    ),
  )
  const [rejected, setRejected] = useState(initial?.rejected ?? [])
  const [parse, setParse] = useState(true)
  const tableConfigs = useRef(new Map<File, TableUploadConfig>())
  const updateTableConfig = useCallback(
    (file: File, config?: TableUploadConfig) => {
      if (config) tableConfigs.current.set(file, config)
      else tableConfigs.current.delete(file)
    },
    [],
  )

  // The image previews of files that were still listed.
  const listed = useRef(files)
  useEffect(() => {
    listed.current = files
  }, [files])
  useEffect(
    () => () => {
      for (const { preview } of listed.current)
        if (preview) URL.revokeObjectURL(preview)
    },
    [],
  )

  const check = useCallback(
    (chosen: File[], current: UploadFile[]) => {
      const result = checkFiles(chosen, current, pendingFiles(kbId))
      setRejected(result.rejected)
      return result.accepted
    },
    [kbId],
  )

  const start = () => {
    startUploads(
      kbId,
      files.map((file) => ({
        file,
        // Each file's request carries its own roles, so two columns of the
        // same name in different files can never be mixed up.
        parserConfig: isTableParser
          ? tableUploadOptions(tableConfigs.current.get(file))?.parser_config
          : undefined,
      })),
      { parse },
    )
    onClose()
  }

  const uploadTexts: Partial<FileUploaderTexts> = {
    fileTab: t('knowledge.documents.upload.fileTab'),
    folderTab: t('knowledge.documents.upload.folderTab'),
    dropActiveTitle: t('knowledge.documents.upload.dropActiveTitle'),
    fileDropTitle: t('knowledge.documents.upload.fileDropTitle'),
    folderDropTitle: t('knowledge.documents.upload.folderDropTitle'),
    fileDropDescription: (
      <Trans
        i18nKey="knowledge.documents.upload.description"
        components={{
          strong: <span className="font-medium text-fg" />,
        }}
      />
    ),
    folderDropDescription: t(
      'knowledge.documents.upload.folderDropDescription',
    ),
    selectFile: t('knowledge.documents.upload.selectFile'),
    selectFolder: t('knowledge.documents.upload.selectFolder'),
    selectedFiles: (count, maxFileCount) => (
      <>
        {t('knowledge.documents.upload.selectedFiles', { count })}
        <span className="text-fg-subtle"> / {maxFileCount}</span>
      </>
    ),
    clearAll: t('knowledge.documents.upload.clearAll'),
    totalSize: t('knowledge.documents.upload.totalSize'),
    remainingFiles: (count) =>
      t('knowledge.documents.upload.remainingFiles', { count }),
    removeFile: t('knowledge.documents.upload.removeFile'),
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{t('knowledge.documents.upload.title')}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <div className="flex flex-col gap-space-lg">
            <FileUploader
              value={files}
              onValueChange={setFiles}
              checkFiles={check}
              maxSize={UPLOAD_MAX_SIZE}
              maxFileCount={UPLOAD_MAX_COUNT}
              dropzoneHeight="min-h-[180px]"
              listMaxHeight="max-h-[240px]"
              texts={uploadTexts}
            />

            {rejected.length > 0 && (
              <div
                role="alert"
                className="scroll-area max-h-40 overflow-y-auto rounded-radius-lg bg-warning-soft p-space-md"
              >
                <RejectedFiles files={rejected} />
              </div>
            )}

            {isTableParser &&
              files
                .filter(isTableFile)
                .map((file) => (
                  <TableFileColumnConfig
                    key={file.uid}
                    file={file}
                    onChange={updateTableConfig}
                  />
                ))}

            <div className="flex items-center justify-between gap-space-md rounded-radius-lg bg-sunken p-space-md">
              <div className="flex flex-col">
                <span className="text-sm font-medium text-fg">
                  {t('knowledge.documents.upload.parseOnUpload')}
                </span>
                <span className="text-xs text-fg-subtle">
                  {t('knowledge.documents.upload.parseOnUploadDescription')}
                </span>
              </div>
              <Switch
                aria-label={t('knowledge.documents.upload.parseOnUpload')}
                checked={parse}
                onCheckedChange={setParse}
              />
            </div>

            <div className="flex justify-end gap-space-sm border-t border-line-subtle pt-space-md">
              <Button variant="outline" onClick={onClose}>
                {t('knowledge.common.cancel')}
              </Button>
              <Button onClick={start} disabled={files.length === 0}>
                {t('knowledge.documents.upload.uploadCount', {
                  count: files.length,
                })}
              </Button>
            </div>
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
