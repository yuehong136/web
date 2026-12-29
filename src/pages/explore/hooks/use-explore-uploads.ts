import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { uploadConfig } from '@/config/chat'
import { useChatUpload } from '@/hooks/use-chat-upload'
import { toast } from '@/lib/toast'
import { useExploreDrop } from './use-explore-drop'

/** Files for the next question: picked, pasted, or dropped on the page. */
export function useExploreUploads() {
  const { t } = useTranslation()
  // 附件面板；拖入文件时自动打开，松手即上传
  const [trayOpen, setTrayOpen] = useState(false)
  const {
    files,
    uploading,
    upload,
    removeFile,
    clearFiles,
    getUploadedFiles,
    hasError,
    retry,
  } = useChatUpload()
  const add = useCallback(
    (file: File) => {
      if (file.size > uploadConfig.maxSize) {
        toast.error(t('explore.toast.fileTooLarge', { name: file.name }))
        return
      }
      void upload(file).then((result) => {
        if (result)
          toast.success(t('explore.toast.uploadSuccess', { name: file.name }))
      })
    },
    [t, upload],
  )
  const { containerRef, isDragging } = useExploreDrop(
    () => setTrayOpen(true),
    (dropped) => Array.from(dropped).forEach(add),
  )
  const ready = useMemo(() => getUploadedFiles(), [getUploadedFiles])
  const isUploading =
    uploading || files.some((file) => file.status === 'uploading')
  return {
    ready,
    /** A failed file is retried or removed first: the question would go without it. */
    isBlocking: isUploading || hasError,
    clear: clearFiles,
    containerRef,
    isDragging,
    trayOpen,
    setTrayOpen,
    composer: {
      files,
      uploading: isUploading,
      readyCount: ready.length,
      hasError,
      add,
      remove: removeFile,
      retry: (uid: string) => void retry(uid),
    },
  }
}
