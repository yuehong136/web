import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Upload, X } from 'lucide-react'
import {
  DocumentImage,
  DocumentImagePreviewProvider,
} from '@/components/knowledge/document-image'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FinishedImagePicker } from '@/pages/images/finished-image-picker'
import { useUploadImage } from '@/hooks/use-image-generation-request'
import { MAX_FRAME_BYTES } from '@/api/videos'
import type { VideoDraft } from './use-video-draft'

export function FrameField({
  id,
  onChange,
  upload,
  setUpload,
}: {
  id: string | null
  onChange: (id: string | null) => void
  upload: VideoDraft['upload']
  setUpload: VideoDraft['setUpload']
}) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const { mutateAsync } = useUploadImage()
  const uploading = upload === 'running'
  const select = (value: string | null) => {
    // The frame first: whoever waits for the upload looks for it at the end.
    onChange(value)
    setUpload('idle')
  }
  const send = async (file: File) => {
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > MAX_FRAME_BYTES ||
      !file.size
    ) {
      setUpload('failed')
      return
    }
    setUpload('running')
    try {
      const attachment = await mutateAsync(file)
      if (!/^[a-f0-9]{32}$/.test(attachment.id)) throw new Error()
      select(attachment.id)
    } catch {
      setUpload('failed')
    }
  }
  return (
    <div className="space-y-space-sm">
      <div className="flex items-center justify-between gap-space-sm">
        <span className="text-sm font-medium">{t('studio.videos.frame')}</span>
        {id && (
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={t('studio.videos.removeFrame')}
            onClick={() => select(null)}
          >
            <X />
          </Button>
        )}
      </div>
      {id && (
        <DocumentImagePreviewProvider resetKey={id}>
          <div className="flex min-h-24 items-center justify-center overflow-hidden rounded-radius-lg bg-fill-muted">
            <DocumentImage
              source={{ kind: 'runtime', fileId: id }}
              preview
              alt={t('studio.videos.frame')}
              className="max-h-40 w-full object-contain"
            />
          </div>
        </DocumentImagePreviewProvider>
      )}
      <div className="hidden">
        <Input
          type="file"
          ref={input}
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void send(file)
          }}
        />
      </div>
      <div className="flex flex-wrap gap-space-xs">
        <Button
          type="button"
          variant="outline"
          size="sm"
          loading={uploading}
          onClick={() => input.current?.click()}
        >
          <Upload />
          {t('studio.videos.upload')}
        </Button>
        <FinishedImagePicker
          purpose="video_frame"
          disabled={uploading}
          onSelect={select}
        />
      </div>
      <p className="text-xs text-fg-muted">{t('studio.videos.frameHelp')}</p>
      {upload === 'failed' && (
        <p className="text-sm text-danger-fg" role="alert">
          {t('studio.videos.invalid')}
        </p>
      )}
    </div>
  )
}
