import { useTagWeights } from '../use-tag-weights'
import { useCallback, useState } from 'react'
import type { UploadFile } from '@/components/ui/file-uploader'
import { fileToBase64 } from '@/lib/utils'

export const useChunkAddForm = (ownerKey = '') => {
  const [addChunkModalOpen, setAddChunkModalOpen] = useState(false)
  const [content, setContent] = useState('')
  const [importantKwd, setImportantKwd] = useState<string[]>([])
  const [questionKwd, setQuestionKwd] = useState<string[]>([])
  const [image, setImage] = useState<UploadFile[]>([])
  const [session, setSession] = useState(0)

  const { fields, resetWeights, payload } = useTagWeights()
  const reset = useCallback(() => {
    resetWeights()
    setContent('')
    setImportantKwd([])
    setQuestionKwd([])
    setImage([])
  }, [resetWeights])

  const open = useCallback(() => {
    setSession((value) => value + 1)
    setAddChunkModalOpen(true)
  }, [])

  const close = useCallback(() => {
    setSession((value) => value + 1)
    setAddChunkModalOpen(false)
    reset()
  }, [reset])

  const [previousOwner, setPreviousOwner] = useState(ownerKey)
  if (previousOwner !== ownerKey) {
    setPreviousOwner(ownerKey)
    close()
  }

  const canSubmit = content.trim().length > 0 && payload !== null

  const toPayloadAsync = useCallback(
    async () => ({
      ...payload,
      content: content.trim(),
      important_kwd: importantKwd,
      question_kwd: questionKwd,
      image_base64: image.length > 0 ? await fileToBase64(image[0]) : undefined,
    }),
    [content, image, importantKwd, questionKwd, payload],
  )

  return {
    fields,
    addChunkModalOpen,
    session,
    content,
    importantKwd,
    questionKwd,
    image,
    setContent,
    setImportantKwd,
    setQuestionKwd,
    setImage,
    open,
    close,
    reset,
    canSubmit,
    toPayloadAsync,
  }
}

export type ChunkAddForm = ReturnType<typeof useChunkAddForm>
