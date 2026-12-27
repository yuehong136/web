import { useState, useCallback, useEffect, useRef } from 'react'
import type { DropEvent, FileRejection, FileWithPath } from 'react-dropzone'
import type {
  FileUploaderProps,
  FileUploaderTexts,
  UploadFile,
  FileUploadStatus,
} from './types'

interface UseFileUploaderOptions {
  value?: UploadFile[]
  onValueChange?: (files: UploadFile[]) => void
  maxFileCount: number
  onFilesRejected?: (rejected: FileRejection[]) => void
  checkFiles?: FileUploaderProps['checkFiles']
  onRetry?: (file: UploadFile, index: number) => void
  texts: FileUploaderTexts
}

export function useFileUploader({
  value,
  onValueChange,
  maxFileCount,
  onFilesRejected,
  checkFiles,
  onRetry,
  texts,
}: UseFileUploaderOptions) {
  const [internalFiles, setFilesInternal] = useState<UploadFile[]>(value ?? [])
  const fileIdCounter = useRef(0)

  const files = value ?? internalFiles

  const generateFileId = useCallback(() => {
    return `file-${Date.now()}-${++fileIdCounter.current}`
  }, [])

  const setFiles = useCallback(
    (newFiles: UploadFile[]) => {
      setFilesInternal(newFiles)
      onValueChange?.(newFiles)
    },
    [onValueChange],
  )

  const reachesMaxFileCount = files.length >= maxFileCount
  const isDisabled = files.length >= maxFileCount

  const toUploadFile = useCallback(
    (file: File): UploadFile =>
      Object.assign(file, {
        preview: file.type?.startsWith('image/')
          ? URL.createObjectURL(file)
          : undefined,
        status: 'pending' as FileUploadStatus,
        progress: 0,
        uid: generateFileId(),
      }),
    [generateFileId],
  )

  const processAcceptedFiles = useCallback(
    (acceptedFiles: File[]): UploadFile[] => {
      const availableSlots = maxFileCount - files.length
      if (availableSlots <= 0) return []

      const filesToAdd = acceptedFiles.slice(0, availableSlots)

      const existingFiles = new Map(
        files.map((f) => [`${f.name}-${f.size}`, true]),
      )
      const uniqueFiles = filesToAdd.filter(
        (f) => !existingFiles.has(`${f.name}-${f.size}`),
      )

      return uniqueFiles.map(toUploadFile)
    },
    [files, maxFileCount, toUploadFile],
  )

  const addChecked = useCallback(
    (chosen: File[], event?: DropEvent) => {
      const added = checkFiles?.(chosen, files, event) ?? []
      if (added.length) setFiles([...files, ...added.map(toUploadFile)])
    },
    [checkFiles, files, setFiles, toUploadFile],
  )

  const onDrop = useCallback(
    (
      acceptedFiles: File[],
      rejectedFiles: FileRejection[],
      event?: DropEvent,
    ) => {
      if (checkFiles) {
        const chosen = [
          ...acceptedFiles,
          ...rejectedFiles.map(({ file }) => file),
        ]
        addChecked(chosen, event)
        return
      }
      const availableSlots = maxFileCount - files.length
      if (availableSlots <= 0) {
        onFilesRejected?.([
          {
            // Dropzone hands over file-selector FileWithPath objects.
            file: acceptedFiles[0] as FileWithPath,
            errors: [
              {
                code: 'too-many-files',
                message: texts.tooManyFiles(maxFileCount),
              },
            ],
          },
        ])
        return
      }

      const newFiles = processAcceptedFiles(acceptedFiles)
      const updatedFiles = [...files, ...newFiles]
      setFiles(updatedFiles)

      if (rejectedFiles.length > 0) {
        onFilesRejected?.(rejectedFiles)
      }
    },
    [
      files,
      maxFileCount,
      setFiles,
      onFilesRejected,
      checkFiles,
      addChecked,
      processAcceptedFiles,
      texts,
    ],
  )

  const processFilesFromFolder = useCallback(
    (folderFiles: File[]) => {
      if (checkFiles) {
        addChecked(folderFiles)
        return
      }
      const newFiles = processAcceptedFiles(folderFiles)
      if (newFiles.length > 0) {
        const updatedFiles = [...files, ...newFiles]
        setFiles(updatedFiles)
      }
    },
    [files, setFiles, checkFiles, addChecked, processAcceptedFiles],
  )

  const handleRemove = useCallback(
    (index: number) => {
      const file = files[index]
      if (file.preview) {
        URL.revokeObjectURL(file.preview)
      }
      const newFiles = files.filter((_, i) => i !== index)
      setFiles(newFiles)
    },
    [files, setFiles],
  )

  const handleRetry = useCallback(
    (index: number) => {
      const file = files[index]
      if (onRetry) {
        onRetry(file, index)
      }
    },
    [files, onRetry],
  )

  const handleClearAll = useCallback(() => {
    files.forEach((file) => {
      if (file.preview) {
        URL.revokeObjectURL(file.preview)
      }
    })
    setFiles([])
  }, [files, setFiles])

  useEffect(() => {
    return () => {
      files.forEach((file) => {
        if (file.preview) {
          URL.revokeObjectURL(file.preview)
        }
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return {
    files,
    onDrop,
    processFilesFromFolder,
    handleRemove,
    handleRetry,
    handleClearAll,
    reachesMaxFileCount,
    isDisabled,
  }
}
