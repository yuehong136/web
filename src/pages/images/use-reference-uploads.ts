import { useStore } from 'zustand'
import { apiClient } from '@/api/client'
import type { ImageReferenceLimits } from '@/api/llm-provider-types'
import { fitsReference } from '@/pages/images/draft'
import {
  isUploading,
  resolveSlots,
  type DrawingDraft,
  type UploadSlot,
} from '@/pages/images/drawing-draft'
import { useUploadImage } from '@/hooks/use-image-generation-request'

export const imageTypes = ['image/png', 'image/jpeg', 'image/webp']

/** The uploads belong to the draft: they go on, and are attached, without the page. */
export function useReferenceUploads({
  drawing: { state },
  room,
  limits,
  append,
  warn,
}: {
  drawing: DrawingDraft
  room: number
  limits?: ImageReferenceLimits
  append: (files: string[]) => void
  warn: (issue: string) => void
}) {
  const upload = useUploadImage()
  const slots = useStore(state, (drawing) => drawing.slots)
  const setSlots = (slots: UploadSlot[]) => state.setState({ slots })
  const chosen = () => state.getState().slots
  const isRunning = () => isUploading(chosen())

  // Stage the entire selection. A failed first upload must never let a later
  // reference become the edit target until the user removes the failed slot.
  const finish = (next: UploadSlot[]) => {
    const ids = resolveSlots(next)
    if (!ids) return setSlots(next)
    setSlots([])
    if (ids.length) append(ids)
  }
  const run = async (initial: UploadSlot[]) => {
    if (isRunning()) return
    const isOwner = apiClient.captureOwner()
    const next = [...initial]
    setSlots(initial)
    for (const [index, slot] of next.entries()) {
      if (slot.failed || slot.id) continue
      try {
        // The next picture must not go to whoever has signed in meanwhile.
        if (!isOwner()) throw new Error()
        const { id } = await upload.mutateAsync(slot.file)
        if (!/^[0-9a-f]{32}$/.test(id)) throw new Error()
        next[index] = { ...slot, id }
      } catch {
        next[index] = { ...slot, failed: true }
      }
      setSlots([...next])
    }
    finish(next)
  }

  return {
    slots,
    add: (files: File[]) => {
      if (chosen().length || !files.length) return
      if (files.length > room) return warn('limit')
      if (files.some((file) => !imageTypes.includes(file.type)))
        return warn('badUpload')
      if (
        limits &&
        files.some(
          (file) =>
            !fitsReference({ mime_type: file.type, size: file.size }, limits),
        )
      )
        return warn('referenceLimits')
      warn('')
      void run(files.map((file) => ({ file })))
    },
    retry: (index: number) => {
      void run(
        slots.map((slot, i) => (i === index ? { file: slot.file } : slot)),
      )
    },
    remove: (index: number) => {
      if (!isRunning()) finish(slots.filter((_, i) => i !== index))
    },
  }
}
