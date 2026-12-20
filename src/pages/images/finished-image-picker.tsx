import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Images, Image as Placeholder, X } from 'lucide-react'
import type {
  ArtworkDetail,
  VersionInfo,
  VersionSource,
} from '@/api/image-artworks'
import type { ImageBatch } from '@/api/image-generations'
import { Button } from '@/components/ui/button'
import {
  ModalClose,
  ModalContent,
  ModalDescription,
  ModalRoot,
  ModalTitle,
  ModalTrigger,
} from '@/components/ui/modal-primitives'
import { SegmentedControl } from '@/components/ui/segmented-control'
import {
  useArtworkSupport,
  useVersions,
  useVersionRender,
  useWork,
  useWorks,
} from '@/hooks/use-artwork-request'
import { useDocumentImage } from '@/hooks/use-document-image'
import { useImageGallery } from '@/hooks/use-image-generation-request'
import { useNearArtwork } from '@/pages/images/use-near-artwork'
import { ns, WorkError } from '@/pages/images/work-feedback'
import '@/pages/images/finished-image-picker.css'

type Props = {
  purpose: 'video_frame' | 'export'
  disabled?: boolean
  versionsOnly?: boolean
  label?: string
  hint?: string
  exclude?: string[]
  onSelect: (fileId: string, source?: VersionSource) => void
}
const key = ns + 'layout.picker.'
const grid = 'finished-picker-grid'
export function originalPictures(batch: ImageBatch) {
  if (
    batch.state !== 'succeeded' ||
    batch.params.layer_decomposition ||
    batch.edit_candidate ||
    batch.background_candidate
  )
    return []
  return batch.images.filter((image) => !image.layer)
}
function dimensions(item: { width?: number | null; height?: number | null }) {
  return item.width && item.height ? item.width + ' × ' + item.height : ''
}
function Tile({
  file,
  label,
  caption,
  select,
  disabled,
}: {
  file?: string | null
  label: string
  caption: string
  select: () => void
  disabled?: boolean
}) {
  const { root, visible } = useNearArtwork<HTMLButtonElement>()
  const image = useDocumentImage(
    visible && file ? { kind: 'runtime', fileId: file } : null,
  )
  return (
    <button
      ref={root}
      type="button"
      disabled={disabled}
      onClick={select}
      aria-label={[label, caption].filter(Boolean).join(' · ')}
      className="flex min-w-0 cursor-pointer flex-col gap-space-xs rounded-radius-lg border border-line-subtle p-space-xs text-left text-xs focus-ring hover:bg-fill-hover disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span className="grid aspect-square w-full place-items-center overflow-hidden rounded-radius-md bg-sunken">
        {image.objectUrl ? (
          <img
            className="size-full min-h-0 object-contain"
            src={image.objectUrl}
            alt=""
          />
        ) : (
          <Placeholder className="size-icon-lg text-fg-muted" />
        )}
      </span>
      <span className="w-full truncate font-medium" title={label}>
        {label}
      </span>
      <span className="text-fg-muted tabular-nums">{caption}</span>
    </button>
  )
}
function More({
  query,
}: {
  query: {
    hasNextPage: boolean
    isFetching: boolean
    fetchNextPage: () => Promise<unknown>
  }
}) {
  const { t } = useTranslation()
  return query.hasNextPage ? (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={query.isFetching}
      onClick={() => void query.fetchNextPage()}
    >
      {t('studio.images.more')}
    </Button>
  ) : null
}
function Originals({ onSelect, exclude }: Props) {
  const { t } = useTranslation()
  const gallery = useImageGallery()
  const pictures =
    gallery.data?.pages.flatMap((page) =>
      page.items.flatMap(originalPictures),
    ) ?? []
  return (
    <>
      {gallery.isPending && <output>{t('common.loading')}</output>}
      {gallery.isError && (
        <WorkError error={gallery.error} retry={() => void gallery.refetch()} />
      )}
      {gallery.isSuccess && !pictures.length && <p>{t(key + 'empty')}</p>}
      <div className={grid}>
        {pictures.map((image) => (
          <Tile
            key={image.id}
            file={image.id}
            label={image.name}
            caption={dimensions(image)}
            disabled={exclude?.includes(image.id)}
            select={() => onSelect(image.id)}
          />
        ))}
      </div>
      <More query={gallery} />
    </>
  )
}
function Published({
  work,
  purpose,
  onSelect,
  exclude,
}: Props & { work: ArtworkDetail }) {
  const { t } = useTranslation()
  const timeline = useVersions(work)
  const render = useVersionRender(work.id)
  const items = timeline.items.filter((item) => item.kind !== 'files')
  items.sort(
    (a, b) =>
      Number(b.id === work.primary_version_id) -
      Number(a.id === work.primary_version_id),
  )
  const choose = (row: VersionInfo) => {
    if (render.isPending) return
    const pickFile = (file_id: string) =>
      onSelect(file_id, { artwork_id: work.id, version_id: row.id, file_id })
    if (purpose === 'export' && row.kind === 'flat' && row.file_id)
      pickFile(row.file_id)
    else render.mutate({ id: row.id, purpose }, { onSuccess: pickFile })
  }
  return (
    <>
      {timeline.isError && (
        <WorkError
          error={timeline.error}
          retry={() => void timeline.refetch()}
        />
      )}
      {render.isError && <WorkError error={render.error} />}
      {render.isPending && <output>{t(ns + 'rendering')}</output>}
      {!items.length && !timeline.isFetching && <p>{t(key + 'empty')}</p>}
      <div className={grid}>
        {items.map((row) => (
          <Tile
            key={row.id}
            file={row.thumbnail_file_id ?? row.file_id}
            label={
              'V' +
              row.number +
              ' · ' +
              (row.id === work.primary_version_id
                ? t(ns + 'primary')
                : t(ns + 'operation.' + row.operation))
            }
            caption={dimensions(row)}
            disabled={
              render.isPending ||
              (!!row.file_id && exclude?.includes(row.file_id))
            }
            select={() => choose(row)}
          />
        ))}
      </div>
      <More query={timeline} />
    </>
  )
}
function Versions({
  id,
  back,
  ...props
}: Props & { id: string; back: () => void }) {
  const { t } = useTranslation()
  const selected = useWork(id)
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="max-w-full"
        onClick={back}
      >
        <ArrowLeft />
        <span className="truncate">
          {selected.data?.title || t(ns + 'library')}
        </span>
      </Button>
      {selected.isPending && <output>{t('common.loading')}</output>}
      {selected.isError && (
        <WorkError
          error={selected.error}
          retry={() => void selected.refetch()}
        />
      )}
      {selected.data && <Published work={selected.data} {...props} />}
    </>
  )
}
function Works(props: Props) {
  const { t } = useTranslation()
  const list = useWorks({})
  const [current, select] = useState<string>()
  if (current)
    return <Versions {...props} id={current} back={() => select(undefined)} />
  const items = list.data?.pages.flatMap((page) => page.items) ?? []
  return (
    <>
      {list.isPending && <output>{t('common.loading')}</output>}
      {list.isError && (
        <WorkError error={list.error} retry={() => void list.refetch()} />
      )}
      {list.isSuccess && !items.length && <p>{t(key + 'empty')}</p>}
      <div className={grid}>
        {items.map((work) => (
          <Tile
            key={work.id}
            file={work.thumbnail_file_id ?? work.cover_file_id}
            label={work.title || t(ns + 'untitled')}
            caption={t(ns + 'versionCount', { count: work.version_count })}
            select={() => select(work.id)}
          />
        ))}
      </div>
      <More query={list} />
    </>
  )
}

function Choices(props: Props) {
  const { t } = useTranslation()
  const support = useArtworkSupport()
  const [source, setSource] = useState<'works' | 'images'>('works')
  if (support.isPending) return <output>{t('common.loading')}</output>
  return (
    <>
      {!props.versionsOnly && support.data?.compose && (
        <SegmentedControl
          size="sm"
          aria-label={t(ns + 'origin')}
          value={source}
          onValueChange={setSource}
          options={[
            { value: 'works', label: t(ns + 'library') },
            { value: 'images', label: t(key + 'originals') },
          ]}
        />
      )}
      {support.isError && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => void support.refetch()}
        >
          {t(key + 'retry')}
        </Button>
      )}
      <div className="min-h-0 space-y-space-sm overflow-auto overscroll-contain p-space-2xs">
        {source === 'works' && support.data?.compose ? (
          <Works {...props} />
        ) : props.versionsOnly ? null : (
          <Originals {...props} />
        )}
      </div>
    </>
  )
}
export function FinishedImagePicker(props: Props) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const video = props.purpose === 'video_frame'
  const title = props.label ?? t(video ? 'studio.videos.gallery' : key + 'add')
  return (
    <ModalRoot open={open} onOpenChange={setOpen}>
      <ModalTrigger
        render={
          <Button
            type="button"
            size={video || props.label ? 'sm' : 'icon'}
            variant={video || props.label ? 'outline' : 'ghost'}
            disabled={props.disabled}
            aria-label={title}
            title={title}
          />
        }
      >
        <Images />
        {(video || props.label) && title}
      </ModalTrigger>
      <ModalContent className="finished-picker flex max-w-3xl flex-col gap-space-sm overflow-hidden p-space-md">
        <header className="flex items-center justify-between gap-space-xs">
          <ModalTitle className="font-semibold">{title}</ModalTitle>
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
        </header>
        <ModalDescription className="text-xs text-fg-muted">
          {props.hint ?? t(key + (video ? 'video' : 'reference'))}
        </ModalDescription>
        {open && (
          <Choices
            {...props}
            onSelect={(id, source) => {
              setOpen(false)
              props.onSelect(id, source)
            }}
          />
        )}
      </ModalContent>
    </ModalRoot>
  )
}
