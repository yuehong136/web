import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowRight,
  Check,
  FolderPlus,
  LockKeyhole,
  Trash2,
} from 'lucide-react'
import type { VersionSource } from '@/api/image-artworks'
import {
  assetRoles,
  type AssetInput,
  type ProjectAsset,
} from '@/api/image-series'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useVersion } from '@/hooks/use-artwork-request'
import { useProjectAssets } from '@/hooks/use-series-request'
import { FinishedImagePicker } from '@/pages/images/finished-image-picker'
import { useNearArtwork } from '@/pages/images/use-near-artwork'
import { TemplateImage } from '@/pages/images/template-form'
import {
  SeriesDialog,
  SeriesIcon,
  SeriesSelect,
} from '@/pages/images/series-controls'
import {
  newerPin,
  referencesTo,
  switchPin,
} from '@/pages/images/series-project'
import type { SeriesDocument } from '@/pages/images/use-series-document'
import { sk } from '@/pages/images/series-sheet'
import { WorkError } from '@/pages/images/work-feedback'

type Role = AssetInput['role']
function usePinSource(asset: ProjectAsset, visible = true) {
  const { t } = useTranslation()
  const source = useVersion(
    asset.artwork_id,
    visible && asset.layer_id ? asset.version_id : undefined,
  )
  const output = source.data?.output
  const layer =
    output?.kind === 'layers'
      ? output.layers.find((o) => o.layer_id === asset.layer_id)
      : undefined
  const name = layer
    ? t('studio.images.layerIndex', { index: layer.z_index + 1 })
    : asset.layer_id
      ? t(sk + (source.isError ? 'gone' : 'oneLayer'))
      : t(sk + 'whole')
  return {
    source,
    name,
    file: asset.layer_id ? layer?.source_file_id : asset.thumbnail_file_id,
  }
}

export function AssetLabel({ asset }: { asset: ProjectAsset }) {
  const { t } = useTranslation()
  const { root, visible } = useNearArtwork<HTMLSpanElement>()
  const { name } = usePinSource(asset, visible)
  return (
    <span ref={root}>
      {[
        asset.title,
        'V' + asset.number,
        t(sk + 'roles.' + asset.role),
        ...(asset.layer_id ? [name] : []),
      ].join(' · ')}
    </span>
  )
}

function Comparison({ asset }: { asset: ProjectAsset }) {
  const { name, file } = usePinSource(asset)
  return (
    <div className="grid min-w-0 justify-items-center gap-space-xs text-xs">
      <TemplateImage id={file} />
      <span>{'V' + asset.number + ' · ' + name}</span>
    </div>
  )
}

function AssetTile({
  doc,
  pins,
  asset,
  remove,
  added,
  disabled,
}: {
  doc?: SeriesDocument
  pins: ProjectAsset[]
  asset: ProjectAsset
  remove: () => void
  added: boolean
  disabled: boolean
}) {
  const { t } = useTranslation()
  const { root, visible } = useNearArtwork<HTMLLIElement>()
  const { source, file, name } = usePinSource(asset, visible)
  const [comparing, compare] = useState<string>()
  const used = referencesTo(asset, doc?.sheet.rows ?? [])
  const upgrade = used.length ? newerPin(asset, pins) : undefined
  const label = [
    asset.title,
    'V' + asset.number,
    t(sk + 'roles.' + asset.role),
    name,
  ].join(' · ')
  return (
    <li ref={root} className="template-card" data-new={added}>
      <TemplateImage id={file} />
      <div className="min-w-0">
        <strong title={label} className="block truncate">
          {asset.title + ' · V' + asset.number}
        </strong>
        <p>{[t(sk + 'roles.' + asset.role), name].join(' · ')}</p>
        {!!used.length && <p>{t(sk + 'inRows', { count: used.length })}</p>}
        {source.isError && (
          <WorkError error={source.error} retry={() => void source.refetch()} />
        )}
      </div>
      <div className="flex items-center gap-space-xs">
        {added && (
          <output className="template-saved">
            <Check />
            {t(sk + 'added')}
          </output>
        )}
        {doc && upgrade && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled || !doc.synced}
            onClick={() => compare(upgrade.id)}
          >
            {t(sk + 'upgrade', { number: upgrade.number })}
          </Button>
        )}
        <SeriesIcon
          label={t(sk + 'release', { name: label })}
          disabled={disabled || !!used.length}
          action={remove}
        >
          <Trash2 />
        </SeriesIcon>
      </div>
      {doc && upgrade && comparing === upgrade.id && (
        <ConfirmDialog
          open
          title={t(sk + 'comparePins', {
            before: asset.number,
            after: upgrade.number,
          })}
          description={t(sk + 'pinImpact', { count: used.length })}
          onOpenChange={(v) => {
            if (!v) compare(undefined)
          }}
          confirmLabel={t(sk + 'applyChange')}
          onConfirm={() => {
            if (doc.synced && !disabled) {
              doc.patch(switchPin(doc.sheet, asset, upgrade))
              compare(undefined)
            }
          }}
        >
          <p className="truncate text-center font-medium">
            {asset.title + ' · ' + t(sk + 'roles.' + asset.role)}
          </p>
          <div className="series-compare-pins my-space-md grid grid-cols-[1fr_auto_1fr] items-center gap-space-sm">
            <Comparison asset={asset} />
            <ArrowRight aria-hidden className="size-icon-sm text-fg-muted" />
            <Comparison asset={upgrade} />
          </div>
          <p className="max-h-24 overflow-auto text-center text-xs wrap-anywhere text-fg-muted">
            {used.map((r) => r.alias).join(' · ')}
          </p>
        </ConfirmDialog>
      )}
    </li>
  )
}
function AssetForm({
  source,
  submit,
  busy,
  cancel,
}: {
  source: VersionSource
  submit: (input: AssetInput) => void
  busy: boolean
  cancel: () => void
}) {
  const { t } = useTranslation()
  const [role, pickRole] = useState<Role>('background')
  const [layer, select] = useState('whole')
  const version = useVersion(source.artwork_id, source.version_id)
  const output = version.data?.output
  const layers =
    output?.kind === 'layers'
      ? output.layers.filter(
          (l) => l.mode === 'raster' && l.visible && l.opacity > 0,
        )
      : []
  const file =
    layers.find((l) => l.layer_id === layer)?.source_file_id ?? source.file_id
  return (
    <section className="grid gap-space-sm">
      <div className="flex items-center gap-space-sm">
        <TemplateImage id={file} />
        <div className="grid min-w-0 flex-1 gap-space-xs">
          <span className="text-xs text-fg-muted">{t(sk + 'role')}</span>
          <SeriesSelect
            title={t(sk + 'role')}
            disabled={busy}
            value={role}
            choose={(v) => {
              const r = assetRoles.find((i) => i === v)
              if (r) pickRole(r)
            }}
            options={assetRoles.map((value) => ({
              value,
              label: t(sk + 'roles.' + value),
            }))}
          />
        </div>
        {!!layers.length && (
          <div className="grid min-w-0 flex-1 gap-space-xs">
            <span className="text-xs text-fg-muted">{t(sk + 'pickLayer')}</span>
            <SeriesSelect
              title={t(sk + 'pickLayer')}
              disabled={busy}
              value={layer}
              choose={select}
              options={[
                { value: 'whole', label: t(sk + 'whole') },
                ...layers.map((l) => ({
                  value: l.layer_id,
                  label: t('studio.images.layerIndex', {
                    index: l.z_index + 1,
                  }),
                })),
              ]}
            />
          </div>
        )}
      </div>
      <p>{t(sk + 'uses.' + role)}</p>
      {version.isError && (
        <WorkError error={version.error} retry={() => void version.refetch()} />
      )}
      <div className="flex flex-wrap justify-end gap-space-xs">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={cancel}
        >
          {t('common.cancel')}
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={busy || !version.data}
          onClick={() =>
            submit({
              role,
              artwork_id: source.artwork_id,
              version_id: source.version_id,
              layer_id: layer === 'whole' ? null : layer,
            })
          }
        >
          <FolderPlus />
          {t(sk + 'pin')}
        </Button>
      </div>
    </section>
  )
}
export function ProjectShelf({
  doc,
  work,
  close,
}: {
  doc?: SeriesDocument
  work: string
  close: () => void
}) {
  const { t } = useTranslation()
  const [source, pick] = useState<VersionSource>()
  const [removing, remove] = useState<ProjectAsset>()
  const { list, mutation } = useProjectAssets(work)
  const busy = mutation.isPending
  function clear() {
    mutation.reset()
    remove(undefined)
    pick(undefined)
  }
  return (
    <SeriesDialog
      title={t(sk + 'assets')}
      hint={t(sk + 'assetHint')}
      pending={busy}
      close={close}
    >
      {source ? (
        <AssetForm
          source={source}
          busy={busy}
          cancel={clear}
          submit={(pin) =>
            mutation.mutate({ pin }, { onSuccess: () => pick(undefined) })
          }
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-space-xs">
          <span className="inline-flex items-center gap-space-xs text-xs text-fg-muted">
            <LockKeyhole className="size-icon-xs" />
            {t(sk + 'fixedVersion')}
          </span>
          <FinishedImagePicker
            purpose="export"
            versionsOnly
            label={t(sk + 'pickVersion')}
            hint={t(sk + 'chooseHint')}
            disabled={busy}
            onSelect={(_, data) => {
              if (data) {
                mutation.reset()
                pick(data)
              }
            }}
          />
        </div>
      )}
      {mutation.isError && !removing && <WorkError error={mutation.error} />}
      {list.isError && (
        <WorkError error={list.error} retry={() => void list.refetch()} />
      )}
      {list.isPending && <output>{t('common.loading')}</output>}
      {list.data?.length === 0 && !source && <p>{t(sk + 'noAssets')}</p>}
      {!!list.data?.length && (
        <ul className="grid gap-space-xs">
          {list.data.map((asset) => (
            <AssetTile
              key={asset.id}
              pins={list.data ?? []}
              doc={doc}
              asset={asset}
              remove={() => {
                mutation.reset()
                remove(asset)
              }}
              disabled={busy || !!source}
              added={asset.id === mutation.data?.id}
            />
          ))}
        </ul>
      )}
      {removing && (
        <ConfirmDialog
          open
          variant="destructive"
          pending={busy}
          title={t(sk + 'release', {
            name: removing.title + ' · V' + removing.number,
          })}
          description={t(sk + 'releaseHint')}
          onOpenChange={(v) => {
            if (!v && !busy) clear()
          }}
          confirmLabel={t(sk + 'unpin')}
          onConfirm={() =>
            mutation.mutate({ remove: removing.id }, { onSuccess: clear })
          }
        >
          {mutation.isError && <WorkError error={mutation.error} />}
        </ConfirmDialog>
      )}
    </SeriesDialog>
  )
}
