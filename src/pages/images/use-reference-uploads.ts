import { useEffect, useRef, useState } from 'react'
import type { ImageReferenceLimits } from '@/api/llm-provider-types'
import { fitsReference } from '@/pages/images/draft'
import { useUploadImage } from '@/hooks/use-image-generation-request'

export const imageTypes = ['image/png', 'image/jpeg', 'image/webp']
export type UploadSlot = {
  file: File
  id?: string
  failed?: boolean
}

export function resolveSlots(slots: UploadSlot[]) {
  const ids = slots.flatMap((slot) => (slot.id ? [slot.id] : []))
  return ids.length === slots.length ? ids : undefined
}

export function useReferenceUploads({
  room,
  limits,
  append,
  warn,
}: {
  room: number
  limits?: ImageReferenceLimits
  append: (files: string[]) => void
  warn: (issue: string) => void
}) {
  const upload = useUploadImage()
  const [slots, setSlots] = useState<UploadSlot[]>([])
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])

  // Stage the entire selection. A failed first upload must never let a later
  // reference become the edit target until the user removes the failed slot.
  const finish = (next: UploadSlot[]) => {
    const ids = resolveSlots(next)
    if (!ids) return setSlots(next)
    setSlots([])
    if (ids.length) append(ids)
  }
  const run = async (initial: UploadSlot[]) => {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    const next = [...initial]
    setSlots(initial)
    try {
      for (const [index, slot] of next.entries()) {
        if (slot.failed || slot.id) continue
        try {
          const { id } = await upload.mutateAsync(slot.file)
          if (!/^[0-9a-f]{32}$/.test(id)) throw new Error()
          next[index] = { ...slot, id }
        } catch {
          next[index] = { ...slot, failed: true }
        }
        if (controller.signal.aborted) return
        setSlots([...next])
      }
      finish(next)
    } finally {
      active.current = null
    }
  }

  return {
    slots,
    add: (files: File[]) => {
      if (slots.length || !files.length || active.current) return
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
      if (!active.current) finish(slots.filter((_, i) => i !== index))
    },
  }
}
