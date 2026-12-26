import { useEffect } from 'react'
import { useStore } from 'zustand'
import { UploadDock } from './load'
import { uploadStore, watchUploads } from './upload-store'

/** Whether a knowledge base has files on the upload list. */
export const useHasUploads = (datasetId: string | undefined) =>
  useStore(uploadStore, ({ items, rejected }) =>
    [...items, ...rejected].some((entry) => entry.datasetId === datasetId),
  )

/** Shows a knowledge base's uploads in whichever of its sections is open. */
export function UploadDockHost({ datasetId }: { datasetId: string }) {
  const present = useHasUploads(datasetId)
  useEffect(() => watchUploads(datasetId), [datasetId])
  return present ? <UploadDock key={datasetId} datasetId={datasetId} /> : null
}
