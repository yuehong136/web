import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ChevronLeft,
  ChevronRight,
  GitBranch,
  Image,
  Layers,
  Pin,
  Star,
} from 'lucide-react'
import type { ArtworkDetail, VersionInfo } from '@/api/image-artworks'
import { Button } from '@/components/ui/button'
import { useVersions } from '@/hooks/use-artwork-request'
import { useDocumentImage } from '@/hooks/use-document-image'
import { useNearArtwork } from '@/pages/images/use-near-artwork'
import { ns } from '@/pages/images/work-feedback'
import { formatDate } from '@/lib/utils'

interface Props {
  work: ArtworkDetail
  selected?: VersionInfo
  timeline: ReturnType<typeof useVersions>
  choose: (id: string, row?: VersionInfo) => void
  disabled: boolean
}
function Tile({
  row,
  active,
  primary,
  open,
  disabled,
}: {
  row: VersionInfo
  active: boolean
  primary: boolean
  open: () => void
  disabled: boolean
}) {
  const { t } = useTranslation()
  const { root, visible } = useNearArtwork<HTMLButtonElement>()
  const { objectUrl } = useDocumentImage(
    visible && row.thumbnail_file_id
      ? { kind: 'runtime', fileId: row.thumbnail_file_id }
      : null,
  )
  useEffect(() => {
    if (active)
      root.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [active, root])
  const time = formatDate(row.created_at)
  return (
    <button
      className="work-tile focus-ring"
      aria-pressed={active}
      disabled={disabled}
      ref={root}
      title={time}
      type="button"
      onClick={open}
    >
      <span className="work-tile-cover">
        {objectUrl ? (
          <img src={objectUrl} alt="" draggable={false} />
        ) : row.kind === 'layers' ? (
          <Layers />
        ) : (
          <Image />
        )}
      </span>
      <span className="grid min-w-0 gap-space-2xs">
        <span className="flex items-center gap-space-2xs font-medium">
          {'V' + row.number}
          {primary && (
            <Pin
              aria-label={t(ns + 'primary')}
              className="size-icon-xs text-accent-fg"
            />
          )}
          {row.favorite && (
            <Star
              aria-label={t(ns + 'starred')}
              fill="currentColor"
              className="size-icon-xs text-warning-fg"
            />
          )}
        </span>
        <span className="truncate text-fg-muted">
          {t(ns + 'operation.' + row.operation)}
          {row.output_index !== null &&
          row.operation !== 'split' &&
          row.output_index > 0
            ? ' · ' + (row.output_index + 1)
            : ''}
        </span>
      </span>
    </button>
  )
}

export function VersionStrip({
  work,
  selected,
  timeline,
  choose,
  disabled,
}: Props) {
  const { t } = useTranslation()
  const [branch, setBranch] = useState<VersionInfo>()
  const children = useVersions(work, branch?.id)
  const current = branch ? children : timeline
  const rail = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ newer: false, older: false })
  useEffect(() => {
    const list = rail.current
    if (!list) return
    const measure = () => {
      const newer = list.scrollLeft > 1
      const older = list.scrollLeft + list.clientWidth < list.scrollWidth - 1
      setEdges((old) =>
        old.newer === newer && old.older === older ? old : { newer, older },
      )
    }
    const size = new ResizeObserver(measure)
    size.observe(list)
    list.addEventListener('scroll', measure)
    measure()
    return () => {
      size.disconnect()
      list.removeEventListener('scroll', measure)
    }
  }, [branch?.id, current.items.length, current.hasNextPage, current.isError])
  const scroll = (direction: number) =>
    rail.current?.scrollBy?.({
      left: direction * rail.current.clientWidth * 0.74,
    })
  const parent = timeline.items.find(
    (v) => v.id === selected?.parent_version_id,
  )
  return (
    <footer className="work-timeline">
      <div className="work-trail">
        {branch ? (
          <Button
            size="sm"
            variant="secondary"
            type="button"
            onClick={() => setBranch(undefined)}
          >
            <ChevronLeft />
            {t(ns + 'allVersions')}
          </Button>
        ) : (
          <span className="font-medium">
            {t(ns + 'versions')} · {work.version_count}
          </span>
        )}
        {branch ? (
          <span>{t(ns + 'childrenOf', { number: branch.number })}</span>
        ) : (
          selected?.parent_version_id &&
          (selected.parent_removed ? (
            <span className="text-fg-subtle">{t(ns + 'parentRemoved')}</span>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={() => choose(selected.parent_version_id!)}
            >
              <GitBranch />
              {parent
                ? t(ns + 'parent', { number: parent.number })
                : t(ns + 'toParent')}
            </Button>
          ))
        )}
        {!!selected?.child_count && branch?.id !== selected.id && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => setBranch(selected)}
          >
            <GitBranch />
            {t(ns + 'branches', { count: selected.child_count })}
          </Button>
        )}
        {(edges.newer || edges.older) && (
          <div className="work-arrows">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t(ns + 'newer')}
              disabled={!edges.newer}
              onClick={() => scroll(-1)}
            >
              <ChevronLeft />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t(ns + 'older')}
              disabled={!edges.older}
              onClick={() => scroll(1)}
            >
              <ChevronRight />
            </Button>
          </div>
        )}
      </div>
      <div className="work-rail" ref={rail}>
        {current.items.map((row) => (
          <Tile
            key={row.id}
            row={row}
            primary={row.id === work.primary_version_id}
            active={row.id === selected?.id}
            open={() => choose(row.id, row)}
            disabled={disabled}
          />
        ))}
        {current.isFetching && !current.items.length && (
          <output>{t('common.loading')}</output>
        )}
        {current.isError && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void current.refetch()}
          >
            {t('common.retry')}
          </Button>
        )}
        {current.hasNextPage && (
          <Button
            type="button"
            variant="outline"
            disabled={current.isFetching}
            size="sm"
            onClick={() => void current.fetchNextPage()}
          >
            {t('studio.images.more')}
          </Button>
        )}
      </div>
    </footer>
  )
}
