import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Brush, ImagePlus, X } from 'lucide-react'
import {
  DocumentImage,
  DocumentImagePreviewProvider,
} from '@/components/knowledge/document-image'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { useUploadImage } from '@/hooks/use-image-generation-request'
import type { SelectionEditor } from '@/components/image-editor/selection-editor'

export function References({
  ids,
  mask,
  max,
  limits,
  remove,
  add,
  setMask,
  setBusy,
}: {
  ids: string[]
  mask: string | null
  max: number
  limits: { max: number; masked: number }
  remove: (index: number) => void
  add: (id: string) => void
  setMask: (id: string | null) => void
  setBusy: (busy: boolean) => void
}) {
  const { t } = useTranslation()
  const fileInput = useRef<HTMLInputElement>(null)
  const upload = useUploadImage()
  const maskUpload = useUploadImage()
  const [Editor, setEditor] = useState<typeof SelectionEditor | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const choose = async (file: File) => {
    setBusy(true)
    setError('')
    try {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
        throw new Error()
      const attachment = await upload.mutateAsync(file)
      if (!/^[0-9a-f]{32}$/.test(attachment.id)) throw new Error()
      add(attachment.id)
    } catch {
      setError('badUpload')
    } finally {
      setBusy(false)
    }
  }
  const open = async () => {
    setBusy(true)
    setLoading(true)
    setError('')
    try {
      const module = await import('@/components/image-editor/selection-editor')
      setEditor(() => module.SelectionEditor)
    } catch {
      setError('editorError')
    } finally {
      setLoading(false)
      setBusy(false)
    }
  }

  return (
    <div className="space-y-space-sm">
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <span className="text-sm font-medium">
          {t('studio.images.references')}{' '}
          <span className="text-fg-muted tabular-nums">
            {ids.length}/{max}
          </span>
        </span>
        <Input
          type="file"
          className="hidden"
          ref={fileInput}
          accept="image/png,image/jpeg,image/webp"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void choose(file)
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          loading={upload.isPending}
          disabled={ids.length >= max}
          onClick={() => fileInput.current?.click()}
        >
          <ImagePlus />
          {t('studio.images.add')}
        </Button>
      </div>
      {ids.length > 0 && (
        <DocumentImagePreviewProvider resetKey={ids.join('-')}>
          <div className="flex flex-wrap gap-space-sm">
            {ids.map((id, index) => (
              <div
                key={id}
                className="relative flex size-20 items-center justify-center rounded-radius-lg border border-line bg-fill-muted"
              >
                <DocumentImage
                  source={{ kind: 'runtime', fileId: id }}
                  alt={t('studio.images.references')}
                  className="size-20 rounded-radius-lg object-contain"
                  preview
                />
                <Button
                  className="absolute -top-1 -right-1 size-6 rounded-full"
                  type="button"
                  size="icon-sm"
                  variant="outline"
                  aria-label={t('studio.images.removeRef', {
                    index: index + 1,
                  })}
                  onClick={() => remove(index)}
                >
                  <X />
                </Button>
              </div>
            ))}
          </div>
        </DocumentImagePreviewProvider>
      )}
      {ids[0] && (
        <div className="flex flex-wrap gap-space-xs">
          {limits.masked > 0 && (
            <Button
              type="button"
              variant={mask ? 'secondary' : 'outline'}
              size="sm"
              loading={loading}
              disabled={ids.length > limits.masked}
              aria-label={
                loading ? t('studio.images.loadingEditor') : undefined
              }
              onClick={() => void open()}
            >
              <Brush />
              {t(
                mask ? 'studio.images.changeSelection' : 'studio.images.select',
              )}
            </Button>
          )}
          {mask && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setMask(null)}
            >
              <X />
              {t('studio.images.clear')}
            </Button>
          )}
        </div>
      )}
      {limits.masked > 0 && limits.masked < limits.max && (
        <p className="text-xs text-fg-muted">
          {t('studio.images.selectionLimit', { max: limits.masked })}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger-fg">
          {t('studio.images.' + error)}
        </p>
      )}
      {Editor && ids[0] && (
        <Editor
          fileId={ids[0]}
          initialMaskId={mask ?? undefined}
          onClose={() => setEditor(null)}
          onConfirm={async (file) => {
            const attachment = await maskUpload.mutateAsync(file)
            if (!/^[0-9a-f]{32}$/.test(attachment.id)) throw new Error()
            setMask(attachment.id)
          }}
        />
      )}
    </div>
  )
}
