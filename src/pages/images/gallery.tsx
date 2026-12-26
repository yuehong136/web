import { useState } from 'react'
import { TrialCard, ResumeTrial } from '@/pages/images/edit-trial'
import { useTranslation } from 'react-i18next'
import {
  CircleAlert,
  Columns2,
  Images,
  LoaderCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { isImagePending, type ImageBatch } from '@/api/image-generations'
import { billingWarning } from '@/components/image-editor/image-limits'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { useRemoveImageBatch } from '@/hooks/use-image-generation-request'
import { Attribution, type ArtworkActions } from '@/pages/images/artwork'
import type { CompareImage, ComparePair } from '@/pages/images/artwork-compare'
import { artworkStops } from '@/pages/images/artwork-order'
import { BatchTiles } from '@/pages/images/batch-tiles'
import { ImageModelCatalog } from '@/pages/images/image-model-catalog'
import { reservesTiles } from '@/pages/images/pending-batch'
import type { Drawing } from '@/pages/images/use-drawing'
import { ShelfSwitch } from '@/pages/images/work-entry'

const Library = lazyPanel(async () => ({
  default: (await import('@/pages/images/work-library')).WorkLibrary,
}))

const Preview = lazyPanel(async () => ({
  default: (await import('@/pages/images/artwork-preview')).ArtworkPreview,
}))
const Compare = lazyPanel(async () => ({
  default: (await import('@/pages/images/artwork-compare')).ArtworkCompare,
}))

function problem(batch: ImageBatch) {
  const warning = billingWarning(batch)
  if (warning) return warning
  switch (batch.error_code) {
    case 'model_unavailable':
      return 'missing'
    case 'invalid_reference':
      if (batch.params.layer_decomposition) return 'splitInput'
      if (
        batch.params.background === 'transparent' &&
        batch.provider === 'VolcEngine'
      )
        return 'alphaInput'
      return 'invalid_reference'
    case 'provider_quota':
    case 'invalid_parameters':
    case 'invalid_mask':
    case 'refused':
      return batch.error_code
    default:
      return 'failed'
  }
}

function Job({
  batch,
  actions,
}: {
  batch: ImageBatch
  actions: ArtworkActions
}) {
  const { t } = useTranslation()
  const busy = isImagePending(batch)
  return (
    <article className="flex flex-wrap items-center gap-space-sm rounded-radius-lg border border-line-subtle bg-surface p-space-md">
      {busy ? (
        <LoaderCircle className="size-icon-md text-accent-fg motion-safe:animate-spin" />
      ) : (
        <CircleAlert className="size-icon-md text-warning-fg" />
      )}
      <div className="min-w-0 flex-1 basis-40 space-y-space-2xs">
        <p className="truncate text-sm" title={batch.prompt}>
          {batch.prompt || t('studio.images.layers')}
        </p>
        <Attribution batch={batch} />
        {busy ? (
          <output className="text-xs text-accent-fg">
            {t('studio.images.' + batch.state)}
          </output>
        ) : (
          <p className="text-xs text-warning-fg">
            {t('studio.images.' + problem(batch))}
          </p>
        )}
      </div>
      <div className="ml-auto flex items-center gap-space-xs">
        <ResumeTrial batch={batch} actions={actions} />
        {!batch.edit_candidate &&
          !batch.background_candidate &&
          !billingWarning(batch) && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={actions.drawing.disabled}
              onClick={() => actions.drawing.reuse(batch)}
            >
              <RotateCcw />
              {t(busy ? 'studio.images.reuse' : 'studio.images.adjust')}
            </Button>
          )}
        {!busy && (
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            disabled={actions.drawing.disabled}
            aria-label={t('common.delete')}
            onClick={() => actions.remove(batch)}
          >
            <Trash2 />
          </Button>
        )}
      </div>
    </article>
  )
}

function Start({ drawing }: { drawing: Drawing }) {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-space-sm px-space-sm py-space-lg text-center">
      <Images className="mb-space-xs size-9 text-fg-muted" aria-hidden />
      <h3 className="text-lg font-medium">{t('studio.images.empty')}</h3>
      <p className="text-sm text-fg-muted">{t('studio.images.emptyHint')}</p>
      <div className="mt-space-sm flex flex-wrap justify-center gap-space-sm">
        {['cover', 'product', 'story'].map((key) => (
          <Button
            key={key}
            type="button"
            variant="outline"
            size="sm"
            disabled={drawing.disabled}
            onClick={() => {
              const value = drawing.form.getValues('prompt')
              drawing.form.setValue(
                'prompt',
                [value, t('studio.images.example.' + key)]
                  .filter(Boolean)
                  .join('\n')
                  .slice(0, 32000),
              )
              drawing.form.setFocus('prompt')
            }}
          >
            {t('studio.images.exampleTitle.' + key)}
          </Button>
        ))}
      </div>
    </div>
  )
}

function byDate(items: ImageBatch[]) {
  const groups = new Map<number, ImageBatch[]>()
  for (const batch of items) {
    const date = new Date(batch.created_at).setHours(0, 0, 0, 0)
    const values = groups.get(date) ?? []
    values.push(batch)
    groups.set(date, values)
  }
  return [...groups]
}

const focusSearch = (element: HTMLInputElement | null) => element?.focus()

export function Gallery({
  drawing,
  hold,
}: {
  drawing: Drawing
  hold?: ArtworkActions['hold']
}) {
  const { t, i18n } = useTranslation()
  const dateFormat = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: 'medium',
  })
  const { gallery, batches, disabled, scrollRef, limits } = drawing
  const remove = useRemoveImageBatch()
  const [target, setTarget] = useState<ImageBatch>()
  const [heading, setHeading] = useState<HTMLHeadingElement | null>(null)
  const { search, setSearch } = drawing
  const [preview, setPreview] = useState<{ id: string; index: number }>()
  const [picks, setPicks] = useState<CompareImage[]>()
  const [pair, setPair] = useState<ComparePair>()
  const opened = batches.find((batch) => batch.id === preview?.id)
  const needle = search?.trim().toLocaleLowerCase()
  const works = batches.filter((batch) => batch.state === 'succeeded')
  // What is being drawn already has its place among the finished pictures.
  const tiles = batches.filter(
    (batch) => batch.state === 'succeeded' || reservesTiles(batch),
  )
  const results = needle
    ? tiles.filter((batch) =>
        [batch.model_name, batch.prompt, batch.provider].some((value) =>
          value.toLocaleLowerCase().includes(needle),
        ),
      )
    : tiles
  const jobs = batches.filter((batch) => !tiles.includes(batch))
  const pending = jobs.filter(isImagePending)
  const failed = jobs.filter((job) => !isImagePending(job))
  const [showFailed, setShowFailed] = useState(false)
  const unavailable = gallery.isError || gallery.progressError
  const openCompare = (images: ComparePair) => {
    setPicks(undefined)
    setPreview(undefined)
    setPair(images)
  }
  const actions: ArtworkActions = {
    drawing,
    hold,
    studio: drawing.studio,
    close: () => setPreview(undefined),
    preview: (batch, index) => setPreview({ id: batch.id, index }),
    compare: openCompare,
    pick: (image) => {
      setPreview(undefined)
      const first = picks?.[0]
      if (!first) return setPicks([image])
      if (first.id === image.id) return setPicks([])
      openCompare([first, image])
    },
    remove: (batch) => {
      setPreview(undefined)
      remove.reset()
      setTarget(batch)
    },
  }
  if (drawing.studio.caps && drawing.studio.library)
    return <Library drawing={drawing} />
  return (
    <section
      aria-labelledby="gallery-title"
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="drawing-gallery-header">
        {search != null ? (
          <div className="min-w-0 flex-1">
            <Input
              type="search"
              aria-label={t('studio.images.search')}
              placeholder={t('studio.images.search')}
              ref={focusSearch}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  setSearch(undefined)
                }
              }}
            />
          </div>
        ) : null}
        <h2
          id="gallery-title"
          tabIndex={-1}
          ref={setHeading}
          className={
            search != null || drawing.studio.caps
              ? 'sr-only'
              : 'truncate text-lg font-semibold'
          }
        >
          {t(
            drawing.studio.caps
              ? 'studio.images.work.recent'
              : 'studio.images.gallery',
          )}
        </h2>
        {search == null && drawing.studio.caps && (
          <ShelfSwitch drawing={drawing} />
        )}
        <div className="drawing-gallery-actions ml-auto flex items-center gap-space-xs">
          {search == null && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="drawing-new"
                disabled={disabled}
                aria-label={t('studio.images.newDrawing')}
                title={t('studio.images.newDrawing')}
                onClick={drawing.newDrawing}
              >
                <Plus />
                <span>{t('studio.images.newDrawing')}</span>
              </Button>
              <ImageModelCatalog />
              {failed.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="drawing-issues text-warning-fg"
                  aria-label={t('studio.images.issues', {
                    count: failed.length,
                  })}
                  title={t('studio.images.issues', { count: failed.length })}
                  aria-expanded={showFailed}
                  onClick={() => setShowFailed(!showFailed)}
                >
                  <CircleAlert />
                  <span>
                    {t('studio.images.issues', { count: failed.length })}
                  </span>
                </Button>
              )}
              {works.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant={picks ? 'secondary' : 'ghost'}
                  className="drawing-compare-trigger"
                  aria-label={t(
                    picks ? 'common.cancel' : 'studio.images.compare',
                  )}
                  title={t(picks ? 'common.cancel' : 'studio.images.compare')}
                  aria-pressed={!!picks}
                  onClick={() => setPicks(picks ? undefined : [])}
                >
                  <Columns2 />
                  <span>
                    {t(picks ? 'common.cancel' : 'studio.images.compare')}
                  </span>
                </Button>
              )}
            </>
          )}
          {(works.length > 0 || search != null) && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t(
                search != null ? 'common.close' : 'studio.images.search',
              )}
              title={t('studio.images.search')}
              onClick={() => setSearch(search != null ? undefined : '')}
            >
              {search != null ? <X /> : <Search />}
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('studio.images.refresh')}
            title={t('studio.images.refresh')}
            disabled={gallery.isFetching}
            onClick={() => void gallery.refetch()}
          >
            <RefreshCw
              className={
                gallery.isFetching ? 'motion-safe:animate-spin' : undefined
              }
            />
          </Button>
        </div>
      </div>
      {picks && (
        <div className="drawing-pick-bar">
          <output>
            {t(
              picks.length
                ? 'studio.images.nextPick'
                : 'studio.images.firstPick',
            )}
          </output>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={t('common.close')}
            onClick={() => setPicks(undefined)}
          >
            <X />
          </Button>
        </div>
      )}
      <div ref={scrollRef} className="drawing-gallery-scroll">
        {drawing.studio.importer.isError && (
          <p role="alert" className="text-sm text-danger-fg">
            {t('studio.images.work.importError')}
          </p>
        )}
        {drawing.studio.importer.isPending && (
          <output className="text-sm text-fg-muted">
            {t('common.loading')}
          </output>
        )}
        {unavailable && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-space-sm text-sm text-danger-fg"
          >
            {t('studio.images.galleryError')}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={gallery.isFetching}
              onClick={() => void gallery.refetch()}
            >
              {t('common.retry')}
            </Button>
          </div>
        )}
        {gallery.isPending && (
          <output className="text-sm text-fg-muted">
            {t('common.loading')}
          </output>
        )}
        {gallery.isSuccess && !batches.length && <Start drawing={drawing} />}
        {pending.map((batch) => (
          <Job key={batch.id} batch={batch} actions={actions} />
        ))}
        {failed
          .filter(
            (batch) =>
              showFailed ||
              !!billingWarning(batch) ||
              !works.length ||
              batch === batches[0],
          )
          .map((batch) => (
            <Job key={batch.id} batch={batch} actions={actions} />
          ))}
        {needle && !results.length && (
          <p className="text-sm text-fg-muted">{t('studio.images.noMatch')}</p>
        )}
        {byDate(results).map(([date, entries]) => (
          <div className="space-y-space-sm" key={date}>
            <h3 className="text-xs font-medium text-fg-muted">
              {dateFormat.format(date)}
            </h3>
            <div className="drawing-grid">
              {entries.map((batch) =>
                batch.edit_candidate || batch.background_candidate ? (
                  <TrialCard
                    key={batch.id}
                    batch={batch}
                    actions={actions}
                    disabled={disabled}
                  />
                ) : (
                  <BatchTiles
                    key={batch.id}
                    batch={batch}
                    actions={actions}
                    picks={picks}
                  />
                ),
              )}
            </div>
          </div>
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
      </div>
      {preview && opened && (
        <Preview
          batch={opened}
          index={preview.index}
          actions={actions}
          stops={artworkStops(
            results.filter((batch) => batch.state === 'succeeded'),
          )}
          loadMore={
            gallery.hasNextPage && !gallery.isFetching && !gallery.isError
              ? gallery.fetchNextPage
              : undefined
          }
        />
      )}
      {pair && (
        <Compare
          pair={pair}
          close={() => setPair(undefined)}
          start={
            !disabled && limits.max > 0
              ? ({ id, origin }) => {
                  setPair(undefined)
                  drawing.start(id, null, origin)
                }
              : undefined
          }
        />
      )}
      <ConfirmDialog
        open={!!target}
        onOpenChange={(open) => {
          if (!open) setTarget(undefined)
        }}
        title={t('studio.images.deleting')}
        description={t(
          target?.edit_target
            ? 'studio.images.work.edits.removeHint'
            : target?.layout_target
              ? 'studio.images.work.layout.background.removeHint'
              : 'studio.images.deleteNote',
        )}
        confirmLabel={t('common.delete')}
        variant="destructive"
        pending={remove.isPending}
        returnFocus={heading}
        onConfirm={() => {
          if (target)
            remove.mutate(target.id, {
              onSuccess: () => {
                drawing.removeBatch(target)
                setTarget(undefined)
                setPicks(undefined)
              },
            })
        }}
      >
        <p className="line-clamp-2 wrap-anywhere">{target?.prompt}</p>
        {!!target?.images.length && (
          <p>{t('studio.images.fileTotal', { count: target.images.length })}</p>
        )}
        {remove.isError && (
          <p role="alert" className="text-danger-fg">
            {t('studio.images.deleteError')}
          </p>
        )}
      </ConfirmDialog>
    </section>
  )
}
