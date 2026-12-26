import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import type { ImageBatch } from '@/api/image-generations'
import {
  useArtworkSupport,
  useImportVersion,
} from '@/hooks/use-artwork-request'

export interface StudioTarget {
  artwork_id: string
  version_id?: string
  draft_id?: string
  edit_id?: string
  task_id?: string
}

export function useArtworkEntry() {
  const support = useArtworkSupport()
  const importer = useImportVersion()
  const [library, setLibrary] = useState(false)
  const [target, open] = useState<StudioTarget>()
  // The page stays through a navigation that ends on it. The open work does not:
  // whoever confirmed leaving unsaved changes expects it to be gone.
  const { key } = useLocation()
  const [entry, setEntry] = useState(key)
  if (entry !== key) {
    setEntry(key)
    setLibrary(false)
    open(undefined)
  }
  const caps = support.data
  const enter = (batch: ImageBatch, index: number) => {
    if (
      !caps ||
      importer.isPending ||
      batch.edit_candidate ||
      batch.background_candidate
    )
      return
    const position = batch.params.layer_decomposition ? 0 : index
    const link = batch.artwork
    if (link?.removed_indexes?.includes(position)) return
    if (link?.link_state === 'ready' && link.version_ids[position]) {
      open({ artwork_id: link.id, version_id: link.version_ids[position] })
      return
    }
    if (batch.saved && caps.write)
      importer.mutate({ batch: batch.id, index: position }, { onSuccess: open })
  }
  return {
    caps,
    library,
    setLibrary,
    target,
    open,
    enter,
    importer,
    probing: support.isPending,
  }
}
