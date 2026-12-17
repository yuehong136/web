import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Images, Upload, X } from 'lucide-react'
import {
  DocumentImage,
  DocumentImagePreviewProvider,
} from '@/components/knowledge/document-image'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  ModalRoot,
  ModalContent,
  ModalTitle,
  ModalClose,
  ModalTrigger,
} from '@/components/ui/modal-primitives'
import {
  useImageGallery,
  useUploadImage,
} from '@/hooks/use-image-generation-request'
import { MAX_FRAME_BYTES } from '@/api/videos'

function Choices({ onSelect }: { onSelect: (id: string) => void }) {
  const { t } = useTranslation()
  const gallery = useImageGallery()
  const pictures =
    gallery.data?.pages.flatMap((page) =>
      page.items.flatMap((batch) => batch.images),
    ) ?? []
  return (
    <div className="space-y-space-base">
      {gallery.isPending && <output>{t('common.loading')}</output>}
      {gallery.isError && (
        <p role="alert">
          {t('studio.images.galleryError')}{' '}
          <Button
            type="button"
            variant="outline"
            onClick={() => void gallery.refetch()}
          >
            {t('common.retry')}
          </Button>
        </p>
      )}
      {gallery.isSuccess && !pictures.length && (
        <p>{t('studio.images.empty')}</p>
      )}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-space-sm">
        {pictures.map((image) => (
          <div
            className="flex aspect-square items-center justify-center overflow-hidden rounded-radius-md bg-fill-muted"
            key={image.id}
          >
            <DocumentImage
              source={{ kind: 'runtime', fileId: image.id }}
              alt={image.name}
              className="aspect-square w-full object-contain"
              onClick={() => onSelect(image.id)}
            />
          </div>
        ))}
      </div>
      {gallery.hasNextPage && (
        <Button
          type="button"
          variant="outline"
          loading={gallery.isFetchingNextPage}
          disabled={gallery.isFetching}
          onClick={() => void gallery.fetchNextPage()}
        >
          {t('studio.images.more')}
        </Button>
      )}
    </div>
  )
}

export function FrameField({
  id,
  onChange,
  setBusy,
}: {
  id: string | null
  onChange: (id: string | null) => void
  setBusy: (value: boolean) => void
}) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const upload = useUploadImage()
  const [error, setError] = useState(false)
  const [open, setOpen] = useState(false)
  const select = (value: string | null) => {
    setOpen(false)
    setError(false)
    onChange(value)
  }
  const send = async (file: File) => {
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > MAX_FRAME_BYTES ||
      !file.size
    ) {
      setError(true)
      return
    }
    setBusy(true)
    try {
      const attachment = await upload.mutateAsync(file)
      if (!/^[a-f0-9]{32}$/.test(attachment.id)) throw new Error()
      select(attachment.id)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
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
          loading={upload.isPending}
          onClick={() => input.current?.click()}
        >
          <Upload />
          {t('studio.videos.upload')}
        </Button>
        <ModalRoot open={open} onOpenChange={setOpen}>
          <ModalTrigger
            render={<Button type="button" size="sm" variant="outline" />}
          >
            <Images />
            {t('studio.videos.gallery')}
          </ModalTrigger>
          <ModalContent className="space-y-space-base p-space-lg">
            <div className="flex items-center justify-between gap-space-base">
              <ModalTitle className="font-semibold">
                {t('studio.videos.gallery')}
              </ModalTitle>
              <ModalClose
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t('common.close')}
                  />
                }
              >
                <X />
              </ModalClose>
            </div>
            {open && <Choices onSelect={select} />}
          </ModalContent>
        </ModalRoot>
      </div>
      <p className="text-xs text-fg-muted">{t('studio.videos.frameHelp')}</p>
      {error && (
        <p className="text-sm text-danger-fg" role="alert">
          {t('studio.videos.invalid')}
        </p>
      )}
    </div>
  )
}
