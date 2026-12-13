import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { PromptInputAttachments } from '@/components/patterns/chat/prompt-input-attachments'
import { uploadConfig, type UploadFile } from '@/config/chat'
import { formatBytes } from '@/lib/utils'
import type { HomeAttachments } from '../hooks/use-home-attachments'

const statusOf = (file: UploadFile, t: TFunction) =>
  file.status === 'uploading'
    ? t('home.attachments.uploading', {
        percent: Math.round(file.percent || 0),
      })
    : file.status === 'error'
      ? t('home.attachments.failedRetry')
      : formatBytes(file.response?.size || file.size || 0)

/** The tray above the draft: pick, drop or paste files; retry or remove each. */
export function HomeAttachmentTray({
  attachments,
}: {
  attachments: HomeAttachments
}) {
  const { t } = useTranslation()
  return (
    <PromptInputAttachments
      className="mb-space-sm"
      files={attachments.files}
      focusFailedOnOpen={attachments.hasError && !attachments.dragging}
      describe={(file) => statusOf(file, t)}
      labels={{
        title: t('home.attachments.title'),
        close: t('home.attachments.close'),
        pick: t('home.attachments.pick'),
        release: t('home.attachments.release'),
        limits: t('home.attachments.limits', {
          count: uploadConfig.maxCount,
          size: Math.round(uploadConfig.maxSize / 1024 / 1024),
        }),
        remove: (name) => t('home.attachments.remove', { name }),
        retry: (name) => t('home.attachments.retry', { name }),
      }}
      maxCount={uploadConfig.maxCount}
      dragging={attachments.dragging}
      onUpload={(file) => void attachments.add(file)}
      onRemove={attachments.remove}
      onRetry={attachments.retry}
      onClose={() => attachments.setOpen(false)}
    />
  )
}
