import { useState, useRef, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ROUTES } from '@/constants'
import { useTranslation } from 'react-i18next'
import {
  Bookmark,
  Check,
  Clapperboard,
  Download,
  ImagePlus,
  Images,
  LoaderCircle,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react'
import {
  isImagePending,
  type GeneratedImage,
  type ImageBatch,
} from '@/api/image-generations'
import {
  DocumentImagePreviewProvider,
  DocumentImage,
} from '@/components/knowledge/document-image'
import { billingWarning } from '@/components/image-editor/image-limits'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useDocumentImage } from '@/hooks/use-document-image'
import {
  type useImageGallery,
  useRemoveImageBatch,
  useSaveImageBatch,
} from '@/hooks/use-image-generation-request'
import { getCurrentLanguage } from '@/locales/i18n'

interface Actions {
  onReuse: (batch: ImageBatch) => void
  onAttach: (id: string) => void
  selected: string[]
  max: number
  disabled: boolean
}

function ImageTile({
  image,
  onAttach,
  selected,
  max,
  disabled,
}: { image: GeneratedImage } & Omit<Actions, 'onReuse'>) {
  const { t } = useTranslation()
  const root = useRef<HTMLDivElement>(null)
  // Read full-resolution blobs only as their tiles approach the viewport.
  const [visible, setVisible] = useState(
    typeof IntersectionObserver === 'undefined',
  )
  useEffect(() => {
    if (!root.current || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '320px' },
    )
    observer.observe(root.current)
    return () => observer.disconnect()
  }, [])
  const source = visible ? { kind: 'runtime' as const, fileId: image.id } : null
  const { objectUrl } = useDocumentImage(source)
  const attached = selected.includes(image.id)
  return (
    <div className="min-w-0 space-y-space-xs" ref={root}>
      <div className="flex aspect-square items-center justify-center overflow-hidden rounded-radius-xl bg-fill-muted">
        {visible && (
          <DocumentImage
            source={source}
            preview
            alt={image.name}
            className="aspect-square w-full cursor-zoom-in object-contain"
          />
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-space-xs">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={disabled || attached || selected.length >= max}
          title={
            selected.length >= max
              ? t('studio.images.limit', { max })
              : undefined
          }
          onClick={() => onAttach(image.id)}
        >
          {attached ? <Check /> : <ImagePlus />}
          {t(attached ? 'studio.images.attached' : 'studio.images.attach')}
        </Button>
        <Button asChild size="icon-sm" variant="ghost">
          <Link
            aria-label={t('studio.videos.toVideo')}
            title={t('studio.videos.toVideo')}
            to={ROUTES.VIDEOS + '?frame=' + image.id}
          >
            <Clapperboard />
          </Link>
        </Button>
        {objectUrl && (
          <Button asChild size="icon-sm" variant="ghost">
            <a
              aria-label={t('studio.images.download')}
              title={t('studio.images.download')}
              href={objectUrl}
              download={image.name}
            >
              <Download />
            </a>
          </Button>
        )}
      </div>
    </div>
  )
}

function problem(batch: ImageBatch) {
  const warning = billingWarning(batch)
  if (warning) return warning
  switch (batch.error_code) {
    case 'model_unavailable':
      return 'missing'
    case 'invalid_reference':
    case 'invalid_parameters':
    case 'invalid_mask':
    case 'refused':
      return batch.error_code
    default:
      return 'failed'
  }
}

function Batch({
  batch,
  actions,
  onDelete,
}: {
  batch: ImageBatch
  actions: Actions
  onDelete: () => void
}) {
  const { t } = useTranslation()
  const save = useSaveImageBatch()
  const pending = isImagePending(batch)
  const chat = batch.source === 'chat'
  const busy = save.isPending || actions.disabled
  return (
    <article className="min-w-0 space-y-space-sm border-b border-line-subtle pb-space-lg">
      <div className="flex flex-wrap items-center gap-x-space-sm gap-y-space-2xs text-xs text-fg-muted">
        <span className="truncate font-medium text-fg">{batch.model_name}</span>
        <time dateTime={batch.created_at}>
          {new Date(batch.created_at).toLocaleString(getCurrentLanguage(), {
            dateStyle: 'medium',
            timeStyle: 'short',
          })}
        </time>
        {chat && (
          <span>
            {t('studio.images.chat')} ·{' '}
            {t(batch.saved ? 'studio.images.saved' : 'studio.images.ephemeral')}
          </span>
        )}
      </div>
      <p className="max-h-24 overflow-auto text-sm wrap-anywhere whitespace-pre-wrap">
        {batch.prompt || t('studio.images.layers')}
      </p>
      {pending ? (
        <div className="flex min-h-32 items-center justify-center gap-space-sm rounded-radius-lg bg-fill-muted text-sm text-fg-muted">
          <LoaderCircle className="size-icon-sm motion-safe:animate-spin" />
          {t('studio.images.' + batch.state)}
        </div>
      ) : batch.state === 'succeeded' ? (
        <DocumentImagePreviewProvider resetKey={batch.id}>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] gap-space-base">
            {batch.images.map((image) => (
              <div className="max-w-md" key={image.id}>
                <ImageTile {...actions} image={image} />
              </div>
            ))}
          </div>
        </DocumentImagePreviewProvider>
      ) : (
        <p className="rounded-radius-md bg-warning-soft p-space-sm text-sm text-warning-fg">
          {t('studio.images.' + problem(batch))}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-space-xs">
        {!billingWarning(batch) && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => actions.onReuse(batch)}
          >
            {batch.state === 'failed' ? <RotateCcw /> : <SlidersHorizontal />}
            {t(
              batch.state === 'failed'
                ? 'studio.images.adjust'
                : 'studio.images.reuse',
            )}
          </Button>
        )}
        {chat && !batch.saved && batch.state === 'succeeded' && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={save.isPending}
            onClick={() => save.mutate(batch.id)}
          >
            <Bookmark />
            {t('studio.images.save')}
          </Button>
        )}
        {!pending && (
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            className="ml-auto"
            aria-label={t('common.delete')}
            title={t('common.delete')}
            disabled={busy}
            onClick={onDelete}
          >
            <Trash2 />
          </Button>
        )}
      </div>
      {save.isError && (
        <p role="alert" className="text-sm text-danger-fg">
          {t('studio.images.saveError')}
        </p>
      )}
    </article>
  )
}

export function Gallery({
  gallery,
  ...actions
}: Actions & { gallery: ReturnType<typeof useImageGallery> }) {
  const { t } = useTranslation()
  const remove = useRemoveImageBatch()
  const [target, setTarget] = useState<ImageBatch | null>(null)
  const [heading, setHeading] = useState<HTMLHeadingElement | null>(null)
  const items = gallery.data?.pages.flatMap((page) => page.items) ?? []
  return (
    <section
      className="min-w-0 space-y-space-lg p-space-lg"
      aria-labelledby="gallery-title"
    >
      <h2
        id="gallery-title"
        ref={setHeading}
        tabIndex={-1}
        className="text-base font-semibold"
      >
        {t('studio.images.gallery')}
      </h2>
      {gallery.isPending && (
        <output className="text-sm text-fg-muted">{t('common.loading')}</output>
      )}
      {gallery.isError && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-space-sm text-sm text-danger-fg"
        >
          {t('studio.images.galleryError')}
          <Button
            type="button"
            size="sm"
            variant="outline"
            loading={gallery.isFetching}
            onClick={() => void gallery.refetch()}
          >
            {t('common.retry')}
          </Button>
        </div>
      )}
      {gallery.isSuccess && items.length === 0 && (
        <div className="flex min-h-72 flex-col items-center justify-center gap-space-sm rounded-radius-xl border border-dashed border-line px-space-base text-center">
          <Images className="mb-space-xs size-10 text-fg-subtle" aria-hidden />
          <h3 className="text-base font-medium">{t('studio.images.empty')}</h3>
          <p className="text-sm text-fg-muted">
            {t('studio.images.emptyHint')}
          </p>
        </div>
      )}
      {items.map((batch) => (
        <Batch
          key={batch.id}
          batch={batch}
          actions={actions}
          onDelete={() => {
            remove.reset()
            setTarget(batch)
          }}
        />
      ))}
      {gallery.hasNextPage && (
        <Button
          type="button"
          variant="outline"
          className="w-full"
          loading={gallery.isFetchingNextPage}
          disabled={gallery.isFetching}
          onClick={() => void gallery.fetchNextPage()}
        >
          {t('studio.images.more')}
        </Button>
      )}
      <ConfirmDialog
        open={!!target}
        onOpenChange={(open) => {
          if (!open) setTarget(null)
        }}
        title={t('studio.images.deleting')}
        description={t('studio.images.deleteNote')}
        confirmLabel={t('common.delete')}
        variant="destructive"
        pending={remove.isPending}
        returnFocus={heading}
        onConfirm={() => {
          if (target)
            remove.mutate(target.id, { onSuccess: () => setTarget(null) })
        }}
      >
        <p className="line-clamp-2 wrap-anywhere">{target?.prompt}</p>
        {remove.isError && (
          <p role="alert" className="text-danger-fg">
            {t('studio.images.deleteError')}
          </p>
        )}
      </ConfirmDialog>
    </section>
  )
}
