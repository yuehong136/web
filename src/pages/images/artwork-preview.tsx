import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Columns2,
  Layers,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import type { GeneratedImage, ImageBatch } from '@/api/image-generations'
import { sourceOf } from '@/pages/images/version-binding'
import {
  DocumentImage,
  DocumentImageFeedback,
} from '@/components/knowledge/document-image'
import { Button } from '@/components/ui/button'
import {
  ModalRoot,
  ModalContent,
  ModalTitle,
  ModalDescription,
} from '@/components/ui/modal-primitives'
import { useDocumentImage } from '@/hooks/use-document-image'
import { layerLayout } from '@/pages/images/layer-layout'
import { WorkEntry } from '@/pages/images/work-entry'
import { LayerStack } from '@/pages/images/layer-stack'
import { useNearArtwork } from '@/pages/images/use-near-artwork'
import { cn } from '@/lib/utils'
import {
  ArtworkButtons,
  Attribution,
  type ArtworkActions,
} from '@/pages/images/artwork'

function Thumbnail({ id }: { id: string }) {
  const { root, visible } = useNearArtwork<HTMLSpanElement>()
  return (
    <span
      ref={root}
      className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-radius-sm"
    >
      {visible && (
        <DocumentImage
          source={{ kind: 'runtime', fileId: id }}
          alt=""
          className="size-9 object-contain"
          retryable={false}
        />
      )}
    </span>
  )
}

function Picture({
  image,
  label,
  actions,
  batch,
}: {
  image: GeneratedImage
  label: string
  actions: ArtworkActions
  batch: ImageBatch
}) {
  const { t } = useTranslation()
  const result = useDocumentImage({ kind: 'runtime', fileId: image.id })
  const [zoom, setZoom] = useState(1)
  const [angle, setAngle] = useState(0)
  const [broken, setBroken] = useState(false)
  const [dimensions, setDimensions] = useState('')
  if (!result.objectUrl || broken)
    return (
      <>
        {broken ? (
          <p role="alert">{t('common.documentImage.invalid')}</p>
        ) : (
          <DocumentImageFeedback image={result} />
        )}
        <div className="flex justify-between gap-space-xs">
          <Button
            size="sm"
            variant="outline"
            type="button"
            disabled={actions.drawing.disabled}
            onClick={() => {
              actions.close()
              actions.drawing.reuse(batch)
            }}
          >
            <SlidersHorizontal />
            {t('studio.images.reuse')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            type="button"
            disabled={actions.drawing.disabled}
            onClick={() => actions.remove(batch)}
          >
            <Trash2 />
            {t('studio.images.deleteBatch')}
          </Button>
        </div>
      </>
    )
  return (
    <>
      <div
        className={cn(
          'drawing-preview-viewport',
          !!image.layer?.z_index && 'drawing-transparency',
        )}
      >
        <div
          className="relative"
          style={{ width: zoom * 100 + '%', height: zoom * 100 + '%' }}
        >
          <img
            src={result.objectUrl}
            alt={label}
            className="absolute max-w-none object-contain"
            onError={() => setBroken(true)}
            onLoad={(event) =>
              setDimensions(
                event.currentTarget.naturalWidth +
                  ' × ' +
                  event.currentTarget.naturalHeight,
              )
            }
            style={{
              width: zoom * 100 + (angle % 180 ? 'cqh' : 'cqw'),
              height: zoom * 100 + (angle % 180 ? 'cqw' : 'cqh'),
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%) rotate(' + angle + 'deg)',
            }}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-space-xs">
        <span className="text-xs text-fg-muted tabular-nums">
          {dimensions}
          {image.layer && dimensions && (
            <>
              {' '}
              ·{' '}
              {t('studio.images.placement', {
                x: image.layer.bounds[0],
                y: image.layer.bounds[1],
                width: image.layer.bounds[2] - image.layer.bounds[0],
                height: image.layer.bounds[3] - image.layer.bounds[1],
              })}
            </>
          )}
        </span>
        <div className="flex items-center gap-space-2xs">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={zoom <= 1}
            aria-label={t('common.documentImage.zoomOut')}
            onClick={() => setZoom(zoom - 0.5)}
          >
            <ZoomOut />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-xs tabular-nums"
            title={t('studio.images.fit')}
            onClick={() => {
              setZoom(1)
              setAngle(0)
            }}
          >
            {zoom * 100}%
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={zoom >= 4}
            aria-label={t('common.documentImage.zoomIn')}
            onClick={() => setZoom(zoom + 0.5)}
          >
            <ZoomIn />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('common.documentImage.rotate')}
            onClick={() => setAngle((angle + 90) % 360)}
          >
            <RotateCw />
          </Button>
        </div>
      </div>
      <ArtworkButtons
        batch={batch}
        image={image}
        actions={actions}
        url={result.objectUrl}
        full
      />
    </>
  )
}

export function ArtworkPreview({
  batch,
  index,
  actions,
}: {
  batch: ImageBatch
  index: number
  actions: ArtworkActions
}) {
  const { t } = useTranslation()
  const selected = batch.images[index]
  const split = batch.params.layer_decomposition === true
  const [stack, setStack] = useState(false)
  const layout = split ? layerLayout(batch.images) : undefined
  const stacked = stack && layout?.previewable
  const label = (image: GeneratedImage, at: number) => {
    if (!split)
      return t('studio.images.candidate', {
        index: at + 1,
        count: batch.images.length,
      })
    if (image.layer?.z_index === 0) return t('studio.images.layerBase')
    if (image.layer)
      return t('studio.images.layerIndex', { index: image.layer.z_index })
    return t('studio.images.fileIndex', { index: at + 1 })
  }
  const other = batch.images[index === 0 ? 1 : 0]
  return (
    <ModalRoot
      open
      onOpenChange={(open) => {
        if (!open) actions.close()
      }}
    >
      <ModalContent className="flex max-w-5xl flex-col gap-space-sm p-space-md max-sm:h-dvh max-sm:max-h-dvh max-sm:w-full max-sm:rounded-none">
        <header className="flex flex-wrap items-center justify-between gap-space-sm">
          <div className="min-w-0">
            <ModalTitle className="text-base font-semibold">
              {stacked
                ? t('studio.images.stack')
                : split || other
                  ? label(selected, index)
                  : t('studio.images.openWork')}
            </ModalTitle>
            <Attribution batch={batch} />
          </div>
          <WorkEntry
            studio={actions.studio}
            batch={batch}
            index={index}
            close={actions.close}
          />
          {layout?.previewable && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="ml-auto"
              onClick={() => setStack(!stack)}
            >
              <Layers />
              {t(stacked ? 'studio.images.singleLayer' : 'studio.images.stack')}
            </Button>
          )}
          {other && !split && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="ml-auto"
              onClick={() =>
                actions.compare([
                  {
                    id: other.id,
                    label: label(other, index === 0 ? 1 : 0),
                    origin: sourceOf(batch, index === 0 ? 1 : 0),
                  },
                  {
                    id: selected.id,
                    label: label(selected, index),
                    origin: sourceOf(batch, index),
                  },
                ])
              }
            >
              <Columns2 />
              {t('studio.images.compare')}
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('common.close')}
            onClick={actions.close}
          >
            <X />
          </Button>
        </header>
        {stacked ? (
          <LayerStack layout={layout} />
        ) : (
          <Picture
            key={selected.id}
            image={selected}
            label={label(selected, index)}
            actions={actions}
            batch={batch}
          />
        )}
        {split && !layout?.previewable && (
          <p className="text-xs text-fg-muted">
            {t(
              layout
                ? 'studio.images.stackLarge'
                : 'studio.images.stackMissing',
            )}
          </p>
        )}
        {other && !stacked && (
          <fieldset
            aria-label={t(
              split ? 'studio.images.viewFiles' : 'studio.images.candidates',
            )}
            className="flex min-w-0 shrink-0 gap-space-xs overflow-x-auto p-space-xs"
          >
            {batch.images.map((image, i) => (
              <button
                key={image.id}
                type="button"
                className={cn(
                  'flex shrink-0 items-center gap-space-xs rounded-radius-lg border border-line-subtle p-space-xs text-xs focus-ring',
                  i === index &&
                    'border-accent-line bg-accent-soft text-accent-fg',
                )}
                aria-label={label(image, i)}
                aria-pressed={i === index}
                onClick={() => actions.preview(batch, i)}
              >
                <Thumbnail id={image.id} />
                {label(image, i)}
              </button>
            ))}
          </fieldset>
        )}
        <ModalDescription className="max-h-24 shrink-0 overflow-y-auto text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap text-fg-muted">
          {batch.prompt || t('studio.images.layers')}
        </ModalDescription>
      </ModalContent>
    </ModalRoot>
  )
}
