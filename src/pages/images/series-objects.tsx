import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Eye,
  EyeOff,
  Link2,
  RotateCcw,
  LockKeyhole,
  FolderPlus,
} from 'lucide-react'
import {
  seriesFormats,
  type ProjectAsset,
  type SeriesRow,
} from '@/api/image-series'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Axis } from '@/pages/images/layout-controls'
import { SeriesSelect, useFieldName } from '@/pages/images/series-controls'
import { change, layoutKey, sk } from '@/pages/images/series-sheet'
import { ns, WorkError } from '@/pages/images/work-feedback'
import type { SeriesStudio } from '@/pages/images/use-series-studio'

type Props = { s: SeriesStudio }
type Kind = 'visibility' | 'positions'
function PropSync({ s, kind }: { s: SeriesStudio; kind: Kind }) {
  const { t } = useTranslation()
  const { row, format, target, doc } = s
  const [confirm, ask] = useState(false)
  const value = row.overrides[format]?.[kind][target]
  const shared = row[kind][target]
  const affected = seriesFormats.filter(
    (f) => f !== format && row.overrides[f]?.[kind][target] === undefined,
  )
  const clear = () => change(row, format, kind, target, undefined)
  if (value === undefined && shared === undefined) return null
  const title = t(sk + 'share.' + kind, { count: affected.length })
  return (
    <div className="series-inline">
      {value !== undefined ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={s.locked}
          onClick={() => doc.update(clear())}
        >
          <Link2 />
          {t(sk + 'reset.' + kind)}
        </Button>
      ) : (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={s.locked}
          onClick={() => ask(true)}
        >
          <RotateCcw />
          {t(sk + 'clear.' + kind)}
        </Button>
      )}
      {value !== undefined && !!affected.length && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={s.locked}
          onClick={() => ask(true)}
        >
          {title}
        </Button>
      )}
      {confirm && (
        <ConfirmDialog
          open
          title={value === undefined ? t(sk + 'clear.' + kind) : title}
          description={t(sk + 'affects', {
            formats: (value === undefined ? [format, ...affected] : affected)
              .map((f) => t(layoutKey + 'board.' + f))
              .join(' · '),
          })}
          onOpenChange={ask}
          confirmLabel={t(sk + 'applyChange')}
          onConfirm={() => {
            doc.update(change(clear(), undefined, kind, target, value))
            ask(false)
          }}
        />
      )}
    </div>
  )
}
function SourceSelect({
  label,
  assets,
  value,
  changeValue,
  disabled,
}: {
  label: string
  assets: ProjectAsset[]
  value?: string | null
  changeValue: (v?: string) => void
  disabled: boolean
}) {
  const { t } = useTranslation()
  const options = [
    { value: 'default', label: t(sk + 'useDefault') },
    ...assets.map((a) => ({
      value: a.id,
      label:
        a.title +
        ' · V' +
        a.number +
        ' · ' +
        t(sk + 'roles.' + a.role) +
        (a.layer_id ? ' · ' + t(sk + 'oneLayer') : ''),
    })),
  ]
  if (value && !assets.some((a) => a.id === value))
    options.push({ value, label: t(sk + 'gone') })
  return (
    <div className="grid min-w-0 gap-space-xs">
      <span className="text-xs text-fg-muted">{label}</span>
      <SeriesSelect
        title={label}
        value={value ?? 'default'}
        disabled={disabled}
        options={options}
        choose={(v) => changeValue(v === 'default' ? undefined : v)}
      />
    </div>
  )
}
function Product({ s, assets }: { s: SeriesStudio; assets: ProjectAsset[] }) {
  const { t } = useTranslation()
  const { row, target } = s
  const pins = assets.filter(
    (a) => a.role === 'product' || a.role === 'original',
  )
  if (!pins.length && !row.products[target]) return null
  return (
    <SourceSelect
      label={t(sk + 'product')}
      assets={pins}
      value={row.products[target]}
      disabled={
        s.locked ||
        (!row.products[target] && Object.keys(row.products).length >= 12)
      }
      changeValue={(id) => {
        const products = { ...row.products }
        if (id) products[target] = id
        else delete products[target]
        s.doc.update({ ...row, products })
      }}
    />
  )
}
export function SeriesBackground({ s }: Props) {
  const { t } = useTranslation()
  const { assets, doc, rows, row } = s
  const [confirm, ask] = useState(false)
  const pins = assets.data?.filter((a) => a.role === 'background') ?? []
  const affected = rows.filter((r) => r.background_id !== row.background_id)
  const title = t(sk + 'applyBackground', { count: affected.length })
  if (!s.withAssets) return null
  return (
    <section className="series-group">
      <div className="layout-row">
        <strong>{t(sk + 'assets')}</strong>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={s.locked || doc.dirty}
          onClick={() => s.open('shelf')}
        >
          <FolderPlus />
          {t(sk + 'manage')}
        </Button>
      </div>
      {assets.isError && (
        <WorkError error={assets.error} retry={() => void assets.refetch()} />
      )}
      {s.saved.layered && (pins.length || row.background_id) ? (
        <>
          <SourceSelect
            label={t(sk + 'rowBackground')}
            value={row.background_id}
            assets={pins}
            disabled={s.locked}
            changeValue={(id) =>
              doc.update({ ...row, background_id: id ?? null })
            }
          />
          {!!affected.length && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={s.locked}
              onClick={() => ask(true)}
            >
              {title}
            </Button>
          )}
        </>
      ) : (
        <p>{t(sk + (s.saved.layered ? 'assetTip' : 'flatTip'))}</p>
      )}
      {confirm && (
        <ConfirmDialog
          open
          title={title}
          description={t(sk + 'affectsRows', {
            names: affected.map((r) => r.alias).join(' · '),
          })}
          onOpenChange={ask}
          confirmLabel={t(sk + 'applyChange')}
          onConfirm={() => {
            doc.patch({
              ...doc.sheet,
              rows: rows.map((r) => ({
                ...r,
                background_id: row.background_id,
              })),
            })
            ask(false)
          }}
        />
      )}
    </section>
  )
}
function visible(row: SeriesRow, key: string, initial: boolean) {
  return row.visibility[key] ?? (row.products[key] ? true : initial)
}
export function SeriesObjects({ s }: Props) {
  const { t } = useTranslation()
  const { row, format, saved, target, board, bindControls } = s
  const field = saved.fields.find((f) => f.id === target)
  const name = useFieldName(saved.fields)
  const layer = saved.objects.find((o) => o.id === target)
  const local = row.overrides[format]
  const shown =
    layer && (local?.visibility[target] ?? visible(row, target, layer.visible))
  const rect = board?.positions.find((p) => p.layer_id === target)
  const pos = local?.positions[target] ?? row.positions[target] ?? rect
  const options = [
    ...saved.fields.map((f) => ({ value: f.id, label: name(f) })),
    ...saved.objects.map((l) => ({
      value: l.id,
      label: t('studio.images.layerIndex', { index: l.z_index + 1 }),
    })),
  ]
  return (
    <section
      ref={bindControls}
      className="series-group focus-ring"
      aria-label={t(sk + 'layers')}
      tabIndex={-1}
    >
      <div className="layout-row">
        <strong>{t(sk + 'layers')}</strong>
        <span className="inline-flex items-center gap-space-2xs text-xs text-fg-muted">
          <LockKeyhole className="size-icon-xs" />
          {t(ns + 'template.fixedCount', { count: saved.protected_count })}
        </span>
      </div>
      <SeriesSelect
        title={t(layoutKey + 'object')}
        options={options}
        value={target}
        choose={s.select}
        disabled={s.locked}
      />
      {layer && (
        <>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={s.locked}
            onClick={() =>
              s.doc.update(change(row, format, 'visibility', target, !shown))
            }
          >
            {shown ? <EyeOff /> : <Eye />}
            {t(sk + (shown ? 'hide' : 'show'), {
              format: t(layoutKey + 'board.' + format),
            })}
          </Button>
          <PropSync s={s} kind="visibility" />
          {s.withAssets && <Product s={s} assets={s.assets.data ?? []} />}
        </>
      )}
      {field && !field.movable ? (
        <p>{t(layoutKey + 'fixedText')}</p>
      ) : (
        <>
          {pos && !s.locked && (
            <div className="grid gap-space-2xs text-xs">
              {(['x', 'y', 'scale'] as const).map((k) => (
                <Axis
                  key={k}
                  label={t(layoutKey + k)}
                  min={k === 'scale' ? 10 : 0}
                  max={k === 'scale' ? 400 : 100}
                  value={pos[k]}
                  change={(v) => s.position({ ...pos, [k]: v }, k)}
                />
              ))}
            </div>
          )}
          <PropSync s={s} kind="positions" />
          <p>
            {t(sk + 'moveTip', { format: t(layoutKey + 'board.' + format) })}
          </p>
        </>
      )}
    </section>
  )
}
