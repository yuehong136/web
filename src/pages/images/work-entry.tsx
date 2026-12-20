import { useTranslation } from 'react-i18next'
import { BookPlus, GitBranch, History, Layers, X } from 'lucide-react'
import { isImageLinking, type ImageBatch } from '@/api/image-generations'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useWork } from '@/hooks/use-artwork-request'
import type { Drawing } from '@/pages/images/use-drawing'

const ns = 'studio.images.work.'

export function ShelfSwitch({ drawing }: { drawing: Drawing }) {
  const { t } = useTranslation()
  return (
    <SegmentedControl<'recent' | 'library'>
      aria-label={t(ns + 'shelves')}
      size="sm"
      value={drawing.studio.library ? 'library' : 'recent'}
      options={[
        { value: 'recent', label: t(ns + 'recent') },
        { value: 'library', label: t(ns + 'library') },
      ]}
      onValueChange={(value) => drawing.studio.setLibrary(value === 'library')}
    />
  )
}

export function WorkEntry({
  studio,
  batch,
  index,
  close,
  compact = false,
}: {
  studio?: Drawing['studio']
  batch: ImageBatch
  index: number
  close?: () => void
  compact?: boolean
}) {
  const { t } = useTranslation()
  if (!studio?.caps || !batch.saved || batch.state !== 'succeeded') return null
  const split = batch.params.layer_decomposition === true
  const position = split ? 0 : index
  if (batch.artwork?.removed_indexes?.includes(position)) return null
  const linked =
    batch.artwork?.link_state === 'ready' &&
    !!batch.artwork.version_ids[position]
  if (!linked && !studio.caps.write) return null
  const pending = isImageLinking(batch)
  const Icon = linked ? (split ? Layers : History) : BookPlus
  const label = t(
    ns +
      (pending
        ? 'linking'
        : !linked
          ? 'import'
          : split && studio.caps.compose
            ? 'editLayers'
            : 'versions'),
  )
  return (
    <Button
      type="button"
      variant={split && !compact ? 'default' : 'ghost'}
      size={compact ? 'icon-sm' : 'sm'}
      title={label}
      aria-label={label}
      disabled={pending || studio.importer.isPending}
      onClick={() => {
        close?.()
        studio.enter(batch, index)
      }}
    >
      <Icon />
      {!compact && label}
    </Button>
  )
}

export function BranchTag({
  drawing,
  work,
}: {
  drawing: Drawing
  work: string
}) {
  const { t } = useTranslation()
  const { data } = useWork(work)
  const parent = drawing.binding.parent
  const version = data?.versions.items.find((v) => v.id === parent?.version_id)
  const title = data?.title || t(ns + 'untitled')
  return (
    <div className="flex min-w-0 items-center gap-space-xs text-xs text-accent-fg">
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={drawing.disabled}
        className="min-w-0"
        onClick={() =>
          drawing.studio.open({
            artwork_id: work,
            version_id: parent?.version_id,
          })
        }
      >
        <GitBranch />
        <span className="truncate">
          {t(ns + (parent ? 'branchFrom' : 'newRootIn'), {
            title,
            version: version
              ? 'V' + version.number
              : parent?.version_id.slice(0, 6),
          })}
        </span>
      </Button>
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        disabled={drawing.disabled}
        aria-label={t(ns + 'detach')}
        title={t(ns + 'detach')}
        onClick={drawing.detach}
      >
        <X />
      </Button>
    </div>
  )
}
