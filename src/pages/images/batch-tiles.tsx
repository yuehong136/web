import { useState, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { RotateCcw } from 'lucide-react'
import { isImagePending, type ImageBatch } from '@/api/image-generations'
import {
  MediaForming,
  MediaProgress,
} from '@/components/page-templates/media-progress'
import { Button } from '@/components/ui/button'
import { useDocumentImage } from '@/hooks/use-document-image'
import {
  Artwork,
  Attribution,
  type ArtworkActions,
} from '@/pages/images/artwork'
import type { CompareImage } from '@/pages/images/artwork-compare'
import { requestedRatio, tileCount } from '@/pages/images/pending-batch'

/**
 * One article with the state of the batch. The tiles after the first only
 * repeat it for the eye.
 */
function PendingTiles({
  batch,
  actions,
  ground,
}: {
  batch: ImageBatch
  actions: ArtworkActions
  ground: string | null
}) {
  const { t } = useTranslation()
  const [natural, setNatural] = useState<number>()
  const count = tileCount(batch)
  const measure = ({ currentTarget }: SyntheticEvent<HTMLImageElement>) =>
    setNatural(currentTarget.naturalWidth / currentTarget.naturalHeight)
  return (
    <article className="contents">
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="drawing-artwork min-w-0 space-y-space-xs"
          aria-hidden={index > 0}
        >
          <div className="drawing-cover">
            <MediaForming url={ground} onLoad={measure} />
            <div
              className="drawing-placeholder"
              style={{ aspectRatio: requestedRatio(batch) ?? (natural || 1) }}
            >
              <MediaProgress
                label={t('studio.images.' + batch.state)}
                since={Date.parse(batch.created_at)}
                queued={batch.state === 'queued'}
              />
            </div>
          </div>
          <div className="drawing-caption">
            {count > 1 && (
              <span className="drawing-candidate">
                {t('studio.images.candidate', { index: index + 1, count })}
              </span>
            )}
            <p className="truncate text-sm font-medium" title={batch.prompt}>
              {batch.prompt}
            </p>
          </div>
          <Attribution batch={batch} />
          <div className="drawing-caption">
            {index === 0 && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="rounded-radius-lg"
                disabled={actions.drawing.disabled}
                onClick={() => actions.drawing.reuse(batch)}
              >
                <RotateCcw />
                {t('studio.images.reuse')}
              </Button>
            )}
          </div>
        </div>
      ))}
    </article>
  )
}

/**
 * A batch in the gallery. While it is being drawn it keeps a place for every
 * picture, and each picture then comes into focus where its tile was. A batch
 * that was finished before the page saw it just shows.
 */
export function BatchTiles({
  batch,
  actions,
  picks,
}: {
  batch: ImageBatch
  actions: ArtworkActions
  /** Set while two pictures are being chosen for comparison. */
  picks?: CompareImage[]
}) {
  const pending = isImagePending(batch)
  const [watched] = useState(pending)
  const [settled, setSettled] = useState(0)
  const revealing = watched && settled < batch.images.length
  // Held here so the blurred reference stays put when a picture takes over.
  const reference = pending || revealing ? batch.image_ids[0] : undefined
  const { objectUrl } = useDocumentImage(
    reference ? { kind: 'runtime', fileId: reference } : null,
  )
  if (pending)
    return <PendingTiles batch={batch} actions={actions} ground={objectUrl} />
  const split = batch.params.layer_decomposition === true
  const files = split ? batch.images.slice(0, 1) : batch.images
  return files.map((image, index) => (
    <Artwork
      key={image.id}
      batch={batch}
      index={index}
      actions={actions}
      selecting={!!picks}
      selected={
        picks?.[0]?.id === (split ? batch.image_ids[0] || image.id : image.id)
      }
      reveal={
        revealing
          ? {
              ground: objectUrl,
              settled: () => setSettled((count) => count + 1),
            }
          : undefined
      }
    />
  ))
}
