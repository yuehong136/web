import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Check,
  Columns2,
  Copy,
  Layers,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react'
import type { GeneratedImage, ImageBatch } from '@/api/image-generations'
import { sourceOf } from '@/pages/images/version-binding'
import { DocumentImage } from '@/components/knowledge/document-image'
import { Button } from '@/components/ui/button'
import {
  ModalRoot,
  ModalContent,
  ModalTitle,
  ModalDescription,
} from '@/components/ui/modal-primitives'
import { useCopyFeedback } from '@/hooks/use-copy-feedback'
import {
  artworkNeighbours,
  type ArtworkStop,
} from '@/pages/images/artwork-order'
import {
  ArtworkStage,
  StageControls,
  useArtworkStage,
} from '@/pages/images/artwork-stage'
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
import '@/pages/images/artwork-viewer.css'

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

/** What is left to do with a batch whose picture cannot be shown. */
function WithoutPicture({
  batch,
  actions,
}: {
  batch: ImageBatch
  actions: ArtworkActions
}) {
  const { t } = useTranslation()
  return (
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
  )
}

function PromptText({ batch }: { batch: ImageBatch }) {
  const { t } = useTranslation()
  const { copiedStates, copyWithFeedback } = useCopyFeedback()
  const copied = copiedStates[batch.id]
  const label = t(copied ? 'common.copied' : 'studio.images.copyPrompt')
  return (
    <div className="artwork-prompt">
      <ModalDescription className="artwork-prompt-text">
        {batch.prompt || t('studio.images.layers')}
      </ModalDescription>
      {batch.prompt && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          title={label}
          onClick={() => void copyWithFeedback(batch.prompt, batch.id)}
        >
          {copied ? <Check className="text-success-fg" /> : <Copy />}
        </Button>
      )}
    </div>
  )
}

export function ArtworkPreview({
  batch,
  index,
  actions,
  stops,
  loadMore,
}: {
  batch: ImageBatch
  index: number
  actions: ArtworkActions
  /** The gallery as it is currently filtered, in the order shown. */
  stops: ArtworkStop[]
  /** Set while the server has more works and is ready to list them. */
  loadMore?: () => unknown
}) {
  const { t } = useTranslation()
  const popup = useRef<HTMLDivElement>(null)
  const selected = batch.images[index]
  const split = batch.params.layer_decomposition === true
  const [stack, setStack] = useState(false)
  const [forward, setForward] = useState(true)
  const layout = split ? layerLayout(batch.images) : undefined
  const stacked = stack && layout?.previewable
  const { previous, next } = artworkNeighbours(stops, batch.id, index)
  const ahead = forward ? next : previous
  const stage = useArtworkStage(selected, batch.id)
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
  const heading = stacked
    ? t('studio.images.stack')
    : split || other
      ? label(selected, index)
      : t('studio.images.openWork')
  const open = (stop: ArtworkStop | undefined, onward: boolean) => {
    if (!stop) return
    setForward(onward)
    actions.preview(stop.batch, stop.index)
  }
  // One page per picture: with a filter, none of the older works may match.
  const asked = useRef('')
  useEffect(() => {
    if (next || !loadMore || asked.current === selected.id) return
    asked.current = selected.id
    loadMore()
  }, [next, loadMore, selected.id])
  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (stacked) return
    const arrow = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
    if (
      !arrow ||
      event.shiftKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.defaultPrevented ||
      // Keys of a menu or popover opened from here arrive through React.
      !(event.target instanceof Node) ||
      !event.currentTarget.contains(event.target)
    )
      return stage.onKeyDown(event)
    event.preventDefault()
    if (event.key === 'ArrowRight') open(next, true)
    else open(previous, false)
  }
  // The next work can lack the button that had the focus. Without a focus
  // inside, the arrow keys would go nowhere.
  useEffect(() => {
    if (!popup.current?.contains(document.activeElement))
      popup.current?.focus({ preventScroll: true })
  }, [selected.id])
  return (
    <ModalRoot
      open
      onOpenChange={(open) => {
        if (!open) actions.close()
      }}
    >
      <ModalContent
        ref={popup}
        initialFocus={popup}
        className="artwork-viewer max-w-6xl p-space-md max-sm:h-dvh max-sm:max-h-dvh max-sm:w-full max-sm:rounded-none"
        onKeyDown={keyDown}
      >
        <header className="artwork-header">
          <div className="min-w-0">
            <ModalTitle className="text-base font-semibold">
              {heading}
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
            className="artwork-close"
            aria-label={t('common.close')}
            onClick={actions.close}
          >
            <X />
          </Button>
        </header>
        {stacked ? (
          <LayerStack layout={layout} />
        ) : (
          <>
            <ArtworkStage
              image={selected}
              label={label(selected, index)}
              ahead={ahead?.batch.images[ahead.index]}
              stage={stage}
              previous={previous && (() => open(previous, false))}
              next={next && (() => open(next, true))}
            />
            <div className="flex flex-wrap items-center justify-between gap-space-xs">
              <span className="text-xs text-fg-muted tabular-nums">
                {stage.current &&
                  stage.current.size.width + ' × ' + stage.current.size.height}
                {selected.layer && stage.current && (
                  <>
                    {' '}
                    ·{' '}
                    {t('studio.images.placement', {
                      x: selected.layer.bounds[0],
                      y: selected.layer.bounds[1],
                      width:
                        selected.layer.bounds[2] - selected.layer.bounds[0],
                      height:
                        selected.layer.bounds[3] - selected.layer.bounds[1],
                    })}
                  </>
                )}
              </span>
              <StageControls stage={stage} />
            </div>
            {stage.current ? (
              <ArtworkButtons
                batch={batch}
                image={selected}
                actions={actions}
                url={stage.current.url}
                full
              />
            ) : (
              <WithoutPicture batch={batch} actions={actions} />
            )}
          </>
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
                onClick={() => open({ batch, index: i }, i > index)}
              >
                <Thumbnail id={image.id} />
                {label(image, i)}
              </button>
            ))}
          </fieldset>
        )}
        <PromptText batch={batch} />
        <output className="sr-only">
          {[heading, batch.prompt.slice(0, 120)].filter(Boolean).join(' · ')}
        </output>
      </ModalContent>
    </ModalRoot>
  )
}
