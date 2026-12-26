import { useState } from 'react'
import { useNearArtwork } from '@/pages/images/use-near-artwork'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import {
  Bookmark,
  Brush,
  Check,
  Clapperboard,
  Columns2,
  Download,
  Ellipsis,
  ImagePlus,
  Layers,
  Pencil,
  SlidersHorizontal,
  SplitSquareHorizontal,
  Trash2,
} from 'lucide-react'
import {
  isImagePending,
  type GeneratedImage,
  type ImageBatch,
} from '@/api/image-generations'
import { DocumentImageFeedback } from '@/components/knowledge/document-image'
import { MediaForming } from '@/components/page-templates/media-progress'
import {
  ActionMenu,
  ActionMenuContent,
  ActionMenuItem,
  ActionMenuTrigger,
} from '@/components/ui/action-menu'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/constants'
import { useDocumentImage } from '@/hooks/use-document-image'
import { useSaveImageBatch } from '@/hooks/use-image-generation-request'
import { cn } from '@/lib/utils'
import type { CompareImage, ComparePair } from '@/pages/images/artwork-compare'
import { BatchUsage } from '@/pages/images/batch-usage'
import type { Drawing } from '@/pages/images/use-drawing'
import { sourceOf } from '@/pages/images/version-binding'
import { WorkEntry } from '@/pages/images/work-entry'

export interface ArtworkActions {
  studio?: Drawing['studio']
  drawing: Pick<
    Drawing,
    | 'refs'
    | 'max'
    | 'disabled'
    | 'limits'
    | 'start'
    | 'select'
    | 'add'
    | 'reuse'
  >
  preview: (batch: ImageBatch, index: number) => void
  pick: (image: CompareImage) => void
  compare: (images: ComparePair) => void
  remove: (batch: ImageBatch) => void
  close: () => void
  /** The picture being dragged out of the gallery, until it is let go. */
  hold?: (picture?: HeldPicture) => void
}

export interface HeldPicture {
  id: string
  origin: ReturnType<typeof sourceOf>
}

/** Names the drag for the browser; the picture itself travels in `hold`. */
export const PICTURE_DRAG = 'application/x-gallery-picture'

export function ArtworkButtons({
  image,
  batch,
  url,
  actions,
  full = false,
}: {
  image: GeneratedImage
  batch: ImageBatch
  url: string
  actions: ArtworkActions
  full?: boolean
}) {
  const { t } = useTranslation()
  const { drawing, close } = actions
  const { disabled, max, refs, limits } = drawing
  const save = useSaveImageBatch()
  const busy = disabled || save.isPending
  const attached = refs.includes(image.id)
  const canAdd = !busy && !attached && refs.length < max
  const source = batch.image_ids[0]
  const origin = sourceOf(
    batch,
    batch.images.findIndex((item) => item.id === image.id),
  )
  const item = { id: image.id, label: batch.model_name, origin }
  const compareBase = () =>
    actions.compare([{ id: source, label: t('studio.images.base') }, item])
  const useBase = () => {
    close()
    drawing.start(image.id, null, origin)
  }
  const brush = () => {
    close()
    void drawing.select(image.id, true, origin)
  }
  const attach = () => {
    close()
    drawing.add([image.id], origin)
  }
  const reuse = () => {
    close()
    drawing.reuse(batch)
  }
  return (
    <>
      <div
        className={cn(
          'flex flex-wrap items-center gap-space-2xs',
          full && 'flex-wrap gap-space-xs',
        )}
      >
        {limits.max > 0 && (
          <Button
            type="button"
            size="sm"
            variant={full ? 'default' : 'secondary'}
            className="rounded-radius-lg"
            disabled={busy}
            onClick={useBase}
          >
            <Pencil />
            {t('studio.images.editThis')}
          </Button>
        )}
        {limits.masked > 0 && (
          <Button
            type="button"
            size={full ? 'sm' : 'icon-sm'}
            variant="ghost"
            disabled={busy}
            title={t('studio.images.paint')}
            aria-label={t('studio.images.paint')}
            onClick={brush}
          >
            <Brush />
            {full && t('studio.images.paint')}
          </Button>
        )}
        {max > 0 && (
          <Button
            type="button"
            size={full ? 'sm' : 'icon-sm'}
            variant="ghost"
            disabled={!canAdd}
            title={t(
              attached
                ? 'studio.images.attached'
                : refs.length >= max
                  ? 'studio.images.limit'
                  : 'studio.images.attach',
              { max },
            )}
            aria-label={t(
              attached ? 'studio.images.attached' : 'studio.images.attach',
            )}
            onClick={attach}
          >
            {attached ? <Check /> : <ImagePlus />}
            {full &&
              t(attached ? 'studio.images.attached' : 'studio.images.attach')}
          </Button>
        )}
        {source && source !== image.id && (
          <Button
            type="button"
            variant="ghost"
            size={full ? 'sm' : 'icon-sm'}
            title={t('studio.images.compareBase')}
            aria-label={t('studio.images.compareBase')}
            onClick={compareBase}
          >
            <SplitSquareHorizontal />
            {full && t('studio.images.compareBase')}
          </Button>
        )}
        <div className="ml-auto flex items-center gap-space-2xs">
          <Button asChild variant="ghost" size="icon-sm">
            <a
              href={url}
              download={image.name}
              title={t('studio.images.download')}
              aria-label={t('studio.images.download')}
            >
              <Download />
            </a>
          </Button>
          <ActionMenu>
            <ActionMenuTrigger asChild>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label={t('studio.images.actions')}
                title={t('studio.images.actions')}
              >
                <Ellipsis />
              </Button>
            </ActionMenuTrigger>
            <ActionMenuContent align="end">
              <ActionMenuItem disabled={busy} onSelect={reuse}>
                <SlidersHorizontal className="size-icon-sm" />
                {t('studio.images.reuse')}
              </ActionMenuItem>
              <ActionMenuItem onSelect={() => actions.pick(item)}>
                <Columns2 className="size-icon-sm" />
                {t('studio.images.pickCompare')}
              </ActionMenuItem>
              {batch.source === 'chat' && !batch.saved && (
                <ActionMenuItem
                  disabled={busy}
                  onSelect={() => save.mutate(batch.id)}
                >
                  <Bookmark className="size-icon-sm" />
                  {t('studio.images.save')}
                </ActionMenuItem>
              )}
              {!batch.params.layer_decomposition && (
                <ActionMenuItem asChild>
                  <Link to={ROUTES.VIDEOS + '?frame=' + image.id}>
                    <Clapperboard className="size-icon-sm" />
                    {t('studio.videos.toVideo')}
                  </Link>
                </ActionMenuItem>
              )}
              <ActionMenuItem
                disabled={busy}
                danger
                onSelect={() => actions.remove(batch)}
              >
                <Trash2 className="size-icon-sm" />
                {t('studio.images.deleteBatch')}
              </ActionMenuItem>
            </ActionMenuContent>
          </ActionMenu>
        </div>
      </div>
      {save.isError && (
        <p role="alert" className="text-xs text-danger-fg">
          {t('studio.images.saveError')}
        </p>
      )}
    </>
  )
}

export function Attribution({ batch }: { batch: ImageBatch }) {
  const { t, i18n } = useTranslation()
  return (
    <div className="flex min-h-6 min-w-0 flex-wrap items-center gap-x-space-xs text-xs text-fg-muted">
      <span className="min-w-0 flex-1 truncate" title={batch.model_name}>
        {batch.model_name}
      </span>
      <span aria-hidden>·</span>
      <time dateTime={batch.created_at}>
        {new Date(batch.created_at).toLocaleTimeString(i18n.language, {
          hour: '2-digit',
          minute: '2-digit',
        })}
      </time>
      {!isImagePending(batch) && <BatchUsage batch={batch} />}
      {batch.source === 'chat' && (
        <span className={cn(!batch.saved && 'text-warning-fg')}>
          {t('studio.images.chat')} ·{' '}
          {t(batch.saved ? 'studio.images.saved' : 'studio.images.ephemeral')}
        </span>
      )}
    </div>
  )
}

export function Artwork({
  batch,
  index,
  actions,
  selecting,
  selected,
  reveal,
}: {
  batch: ImageBatch
  index: number
  actions: ArtworkActions
  selecting: boolean
  selected: boolean
  /** The picture has just been drawn: bring it into focus over its tile. */
  reveal?: { ground: string | null; settled: () => void }
}) {
  const { t } = useTranslation()
  const { root, visible } = useNearArtwork<HTMLElement>()
  const image = batch.images[index]
  const split = batch.params.layer_decomposition === true
  const source = split ? batch.image_ids[0] : undefined
  const { objectUrl, ...feedback } = useDocumentImage(
    visible ? { kind: 'runtime', fileId: source || image.id } : null,
  )
  const [broken, setBroken] = useState(false)
  const [forming, setForming] = useState<'waiting' | 'focusing' | undefined>(
    reveal && 'waiting',
  )
  // A picture that cannot be read says so instead of looking unfinished.
  const formed = feedback.error ? undefined : forming
  const settle = () => {
    if (!forming) return
    setForming(undefined)
    reveal?.settled()
  }
  const label = batch.prompt || t('studio.images.layers')
  const open = () => actions.preview(batch, index)
  const count = batch.images.length
  const caption =
    count > 1
      ? t(split ? 'studio.images.layerFiles' : 'studio.images.candidate', {
          index: index + 1,
          count,
        })
      : ''
  const picture = {
    id: source || image.id,
    label: source ? t('studio.images.base') : batch.model_name,
    origin: sourceOf(batch, index),
  }
  const choose = () => actions.pick(picture)
  const { hold } = actions
  const draggable =
    !!hold && !split && !selecting && !broken && !actions.drawing.disabled
  return (
    <article ref={root} className="drawing-artwork min-w-0 space-y-space-xs">
      <div
        className={cn(
          'drawing-cover',
          selecting && selected && 'drawing-selected',
        )}
        data-forming={formed}
      >
        {formed && <MediaForming url={reveal?.ground} />}
        {!visible || feedback.isLoading ? (
          <div
            className={cn(
              'drawing-placeholder',
              visible && !forming && 'skeleton-shimmer',
            )}
            style={{
              aspectRatio:
                !split && image.width && image.height
                  ? image.width / image.height
                  : undefined,
            }}
          />
        ) : !objectUrl ? (
          <DocumentImageFeedback image={{ ...feedback, objectUrl }} />
        ) : (
          <button
            type="button"
            className="drawing-cover-button focus-ring"
            draggable={draggable}
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'copy'
              event.dataTransfer.setData(PICTURE_DRAG, picture.id)
              hold?.({ id: picture.id, origin: picture.origin })
            }}
            onDragEnd={() => hold?.()}
            aria-pressed={selecting ? selected : undefined}
            aria-label={[
              t(
                selecting
                  ? 'studio.images.pickCompare'
                  : 'studio.images.openWork',
              ),
              caption,
              label.slice(0, 56),
            ]
              .filter(Boolean)
              .join(' · ')}
            onClick={selecting ? choose : open}
          >
            {broken ? (
              <span className="p-space-md text-sm">
                {t('common.documentImage.unavailable')}
              </span>
            ) : (
              <img
                alt={label.slice(0, 120)}
                src={objectUrl}
                width={source ? undefined : image.width}
                height={source ? undefined : image.height}
                className="drawing-cover-image"
                draggable={false}
                onLoad={() => setForming((state) => state && 'focusing')}
                onAnimationEnd={settle}
                onError={() => {
                  setBroken(true)
                  settle()
                }}
              />
            )}
          </button>
        )}
        {selecting && (
          <span
            className={cn(
              'pointer-events-none absolute top-space-sm right-space-sm grid size-7 place-items-center rounded-full border border-line bg-surface',
              selected &&
                'border-accent-solid bg-accent-solid text-accent-on-solid',
            )}
          >
            {selected ? (
              <Check className="size-icon-sm" />
            ) : (
              <Columns2 className="size-icon-sm" />
            )}
          </span>
        )}
      </div>
      <div className="drawing-caption">
        {caption && (
          <span className="drawing-candidate">
            {split && <Layers className="size-icon-sm" />}
            {caption}
          </span>
        )}
        <p className="truncate text-sm font-medium" title={label}>
          {label}
        </p>
        {!split && (
          <div className="ml-auto flex">
            <WorkEntry
              studio={actions.studio}
              batch={batch}
              index={index}
              compact
            />
          </div>
        )}
      </div>
      <Attribution batch={batch} />
      {split ? (
        <div className="flex flex-wrap items-center gap-space-xs">
          <WorkEntry studio={actions.studio} batch={batch} index={0} />
          <Button type="button" variant="secondary" size="sm" onClick={open}>
            <Layers />
            {t('studio.images.viewFiles')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size={actions.studio?.caps && batch.saved ? 'icon-sm' : 'sm'}
            className="ml-auto"
            title={t('studio.images.reuse')}
            aria-label={t('studio.images.reuse')}
            disabled={actions.drawing.disabled}
            onClick={() => actions.drawing.reuse(batch)}
          >
            <SlidersHorizontal />
            {(!actions.studio?.caps || !batch.saved) &&
              t('studio.images.reuse')}
          </Button>
        </div>
      ) : objectUrl && !broken ? (
        <ArtworkButtons
          batch={batch}
          image={image}
          actions={actions}
          url={objectUrl}
        />
      ) : (
        <Button type="button" size="sm" variant="ghost" onClick={open}>
          {t('studio.images.openWork')}
        </Button>
      )}
    </article>
  )
}
