import { useCallback, useEffect, useState } from 'react'
import { prefersLessData, whenSettled } from '@/lib/idle'
import type { KnowledgeBase } from '@/types/api'
import { preloadUploads } from '../../uploads/load'
import {
  checkFiles,
  readDrop,
  type RejectedFile,
} from '../../uploads/upload-rules'
import { pendingFiles, startUploads } from '../../uploads/upload-store'
import { usePageDrop } from '../../uploads/use-page-drop'
import { isTableFile } from '../table-upload-config'

export interface UploadSelection {
  files: File[]
  rejected: RejectedFile[]
}

const NOTHING: UploadSelection = { files: [], rejected: [] }

/**
 * The ways files enter the documents page: the upload dialog, and a drop
 * anywhere on the page. Dropped files start uploading at once; spreadsheets
 * for a table base pass through the dialog, which asks for column roles.
 */
export function useDocumentUpload(
  datasetId: string | undefined,
  knowledgeBase: KnowledgeBase | null,
  setOpen: (open: boolean) => void,
) {
  const [selection, setSelection] = useState(NOTHING)

  useEffect(
    () => (prefersLessData() ? undefined : whenSettled(preloadUploads)),
    [],
  )

  const openUpload = useCallback(() => {
    setSelection(NOTHING)
    setOpen(true)
  }, [setOpen])

  const closeUpload = useCallback(() => {
    setOpen(false)
    setSelection(NOTHING)
  }, [setOpen])

  const dragged = usePageDrop((transfer) => {
    if (!datasetId) return
    void readDrop(transfer).then((drop) => {
      const checked = checkFiles(drop.files, [], pendingFiles(datasetId))
      const files = checked.accepted
      const rejected = [...drop.rejected, ...checked.rejected]
      const asksForRoles =
        !knowledgeBase ||
        (knowledgeBase.parser_id === 'table' && files.some(isTableFile))
      if (files.length && asksForRoles) {
        setSelection({ files, rejected })
        setOpen(true)
      } else
        startUploads(
          datasetId,
          files.map((file) => ({ file })),
          { rejected },
        )
    })
  })

  const dragging = dragged > 0
  useEffect(() => {
    if (dragging) preloadUploads()
  }, [dragging])

  return { dragged, selection, openUpload, closeUpload }
}
