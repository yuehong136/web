import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Check,
  ImageOff,
  Images,
  Layers,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Star,
} from 'lucide-react'
import type { ArtworkFilter, ArtworkSummary } from '@/api/image-artworks'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useWorks } from '@/hooks/use-artwork-request'
import { useDocumentImage } from '@/hooks/use-document-image'
import { useNearArtwork } from '@/pages/images/use-near-artwork'
import type { Drawing } from '@/pages/images/use-drawing'
import { ShelfSwitch } from '@/pages/images/work-entry'
import '@/pages/images/work-library.css'

const ns = 'studio.images.work.'

function WorkCard({ work, open }: { work: ArtworkSummary; open: () => void }) {
  const { root, visible } = useNearArtwork<HTMLButtonElement>()
  const { t, i18n } = useTranslation()
  const thumbnail = useDocumentImage(
    visible && work.thumbnail_file_id
      ? { kind: 'runtime', fileId: work.thumbnail_file_id }
      : null,
  )
  const title = work.title || t(ns + 'untitled')
  return (
    <button
      ref={root}
      className="work-card focus-ring"
      type="button"
      onClick={open}
    >
      <span className="work-card-image">
        {thumbnail.objectUrl ? (
          <img src={thumbnail.objectUrl} alt="" draggable={false} />
        ) : thumbnail.error ? (
          <ImageOff />
        ) : (
          <Images />
        )}
        <span className="work-card-count">
          <Layers />
          {t(ns + 'versionCount', { count: work.version_count })}
        </span>
      </span>
      <span className="flex min-w-0 items-center gap-space-xs">
        <span
          className="min-w-0 flex-1 truncate text-sm font-medium"
          title={title}
        >
          {title}
        </span>
        {work.primary_version_id && (
          <span className="inline-flex items-center gap-space-2xs text-xs text-accent-fg">
            <Check className="size-icon-sm" />
            {t(ns + 'primary')}
          </span>
        )}
      </span>
      <time dateTime={work.updated_at} className="text-xs text-fg-muted">
        {new Date(work.updated_at).toLocaleString(i18n.language, {
          dateStyle: 'medium',
          timeStyle: 'short',
        })}
      </time>
    </button>
  )
}

function dayBoundary(value: string, next = false) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return
  const date = new Date(value + 'T00:00:00')
  if (next) date.setDate(date.getDate() + 1)
  if (
    !Number.isFinite(date.getTime()) ||
    date.getUTCFullYear() < 1 ||
    date.getUTCFullYear() > 9999
  )
    return
  return date.toISOString()
}

export function WorkLibrary({ drawing }: { drawing: Drawing }) {
  const fromId = useId()
  const untilId = useId()
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const [term, setTerm] = useState('')
  const [filter, setFilter] = useState<ArtworkFilter>({})
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  useEffect(() => {
    const timer = setTimeout(
      () => setFilter((old) => ({ ...old, text: term.trim() || undefined })),
      250,
    )
    return () => clearTimeout(timer)
  }, [term])
  const from = dayBoundary(start)
  const until = dayBoundary(end, true)
  const invalid =
    (!!start && !from) || (!!end && !until) || (!!start && !!end && end < start)
  const query = useWorks({
    ...filter,
    from: invalid ? undefined : from,
    until: invalid ? undefined : until,
  })
  const items = [
    ...new Map(
      query.data?.pages.flatMap((page) =>
        page.items.map((row) => [row.id, row] as const),
      ),
    ).values(),
  ]
  const filtered = !!(
    filter.text ||
    filter.model_id ||
    filter.favorite ||
    filter.source ||
    start ||
    end
  )
  const reset = () => {
    setStart('')
    setEnd('')
    setFilter({})
    setTerm('')
  }
  return (
    <section
      className="flex min-h-0 flex-1 flex-col"
      aria-label={t(ns + 'library')}
    >
      <header className="drawing-gallery-header">
        <ShelfSwitch drawing={drawing} />
        <div className="drawing-gallery-actions ml-auto flex items-center gap-space-xs">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="drawing-new"
            aria-label={t('studio.images.newDrawing')}
            disabled={drawing.disabled}
            onClick={drawing.newDrawing}
          >
            <Plus />
            <span>{t('studio.images.newDrawing')}</span>
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant={filter.favorite ? 'secondary' : 'ghost'}
            aria-pressed={!!filter.favorite}
            title={t(ns + 'starred')}
            aria-label={t(ns + 'starred')}
            onClick={() =>
              setFilter({
                ...filter,
                favorite: filter.favorite ? undefined : true,
              })
            }
          >
            <Star fill={filter.favorite ? 'currentColor' : 'none'} />
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant={expanded ? 'secondary' : 'ghost'}
            aria-expanded={expanded}
            aria-label={t(ns + 'filters')}
            title={t(ns + 'filters')}
            onClick={() => setExpanded(!expanded)}
          >
            <SlidersHorizontal />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('common.refresh')}
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <RefreshCw />
          </Button>
        </div>
      </header>
      <div className="drawing-gallery-scroll">
        <div className="work-filter">
          <Input
            type="search"
            value={term}
            inputSize="sm"
            maxLength={160}
            onChange={(event) => setTerm(event.target.value)}
            placeholder={t(ns + 'search')}
            aria-label={t(ns + 'search')}
          />
          {expanded && (
            <>
              <Select
                value={filter.source ?? 'all'}
                onValueChange={(v) =>
                  setFilter({
                    ...filter,
                    source: v === 'chat' || v === 'studio' ? v : undefined,
                  })
                }
              >
                <SelectTrigger aria-label={t(ns + 'origin')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {['all', 'studio', 'chat'].map((k) => (
                    <SelectItem key={k} value={k}>
                      {t(ns + 'from.' + k)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={filter.model_id ?? 'all'}
                onValueChange={(v) =>
                  setFilter({
                    ...filter,
                    model_id: v === 'all' ? undefined : v,
                  })
                }
              >
                <SelectTrigger aria-label={t(ns + 'model')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t(ns + 'model')}</SelectItem>
                  {drawing.models.map((model) => (
                    <SelectItem key={model.id} value={model.id}>
                      {model.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Label htmlFor={fromId}>
                {t(ns + 'since')}
                <Input
                  id={fromId}
                  type="date"
                  inputSize="sm"
                  value={start}
                  max={end || undefined}
                  onChange={(event) => setStart(event.target.value)}
                />
              </Label>
              <Label htmlFor={untilId}>
                {t(ns + 'until')}
                <Input
                  id={untilId}
                  type="date"
                  inputSize="sm"
                  value={end}
                  min={start || undefined}
                  onChange={(event) => setEnd(event.target.value)}
                />
              </Label>
            </>
          )}
          {filtered && (
            <Button type="button" size="sm" variant="ghost" onClick={reset}>
              {t(ns + 'clear')}
            </Button>
          )}
        </div>
        {query.data?.pages.some((page) => page.refresh_available) && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void query.refetch()}
          >
            <RefreshCw />
            {t(ns + 'changed')}
          </Button>
        )}
        {query.isError && (
          <div role="alert" className="text-sm text-danger-fg">
            {t(ns + 'loadError')}{' '}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void query.refetch()}
            >
              {t('common.retry')}
            </Button>
          </div>
        )}
        {query.isPending && (
          <output className="text-sm">{t('common.loading')}</output>
        )}
        {invalid ? (
          <p role="alert" className="text-sm text-warning-fg">
            {t(ns + 'dateError')}
          </p>
        ) : items.length ? (
          <div className="drawing-grid">
            {items.map((work) => (
              <WorkCard
                key={work.id}
                work={work}
                open={() => drawing.studio.open({ artwork_id: work.id })}
              />
            ))}
          </div>
        ) : (
          query.isSuccess && (
            <div className="work-empty">
              <Layers aria-hidden />
              <h3 className="text-base font-medium">
                {t(ns + (filtered ? 'noResults' : 'empty'))}
              </h3>
              {!filtered && (
                <p className="text-sm text-fg-muted">{t(ns + 'emptyHint')}</p>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={
                  filtered ? reset : () => drawing.studio.setLibrary(false)
                }
              >
                {t(ns + (filtered ? 'clear' : 'toRecent'))}
              </Button>
            </div>
          )
        )}
        {query.hasNextPage && (
          <Button
            type="button"
            className="w-full"
            variant="outline"
            disabled={query.isFetching}
            onClick={() => void query.fetchNextPage()}
          >
            {t('studio.images.more')}
          </Button>
        )}
      </div>
    </section>
  )
}
