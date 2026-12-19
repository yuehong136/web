import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { useMutation } from '@tanstack/react-query'
import { agentAPI } from '@/api/agent'
import { toast } from '@/lib/toast'
import i18n from '@/locales/i18n'

// File uploads of an agent run. A module of their own: the run composer and
// the shared agent page load them without the canvas mutations.

export interface UploadCanvasFileParams {
  canvasId: string
  file: File | File[]
  onProgress?: (progress: number) => void
  signal?: AbortSignal
}

export const useUploadCanvasFile = () => {
  const mutation = useMutation({
    mutationFn: async ({
      canvasId,
      file,
      onProgress,
      signal,
    }: UploadCanvasFileParams) => {
      if (onProgress || signal) {
        if (Array.isArray(file)) {
          throw new Error('批量文件上传暂不支持进度回调')
        }

        return agentAPI.uploadCanvasFileWithProgress(
          canvasId,
          file,
          onProgress,
          signal,
        )
      }

      return agentAPI.uploadFile(canvasId, file)
    },
    onError: () => {
      toast.error(i18n.t('common.uploadFailed'))
    },
  })

  return {
    uploadCanvasFile: mutation.mutateAsync,
    isLoading: mutation.isPending,
    isError: mutation.isError,
    error: mutation.error,
  }
}

export const useUploadPublicCanvasFile = (betaToken: string) => {
  const { t } = useTranslation()
  const mutation = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async ({
      canvasId,
      file,
      onProgress,
      signal,
    }: UploadCanvasFileParams) => {
      if (onProgress || signal) {
        if (Array.isArray(file)) {
          throw new Error('批量文件上传暂不支持进度回调')
        }

        return agentAPI.uploadPublicCanvasFileWithProgress(
          canvasId,
          file,
          betaToken,
          onProgress,
          signal,
        )
      }

      return agentAPI.uploadPublicFile(canvasId, file, betaToken)
    },
  })

  const { mutateAsync } = mutation
  const uploadCanvasFile = useCallback(
    async (params: UploadCanvasFileParams) => {
      try {
        return await mutateAsync(params)
      } catch {
        toast.error(t('common.uploadFailed'))
        return null
      }
    },
    [mutateAsync, t],
  )

  return {
    uploadCanvasFile,
    isLoading: mutation.isPending,
    isError: mutation.isError,
    error: mutation.error,
  }
}
