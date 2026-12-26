import { RotateCcw } from 'lucide-react'
import type { SurfacePicture } from '@/api/creative-performance'
import { sampleRigs } from '@/api/creative-stage'
import { Button } from '@/components/ui/button'
import { useImport } from '@/pages/creative/actions'
import { Problem, Tool, useText } from '@/pages/creative/common'
import { ChooseImage } from '@/pages/creative/project-image'
import { useSession } from '@/pages/creative/session'
import {
  picturesOf,
  usePictures,
  type Sheet,
} from '@/pages/creative/stage/cloth'
import { Tuner } from '@/pages/creative/stage/tuner'
import type { Stage } from '@/pages/creative/stage/use-stage'

const names = {
  SilkBanner: 'pgScarf',
  ArmorPlate: 'pgFabricArmor',
  JadePlate: 'pgFabricJade',
} as const
const named = (part: string): part is keyof typeof names =>
  Object.hasOwn(names, part)

// Without a render service the published exercise figures can still be previewed.
const practice = (s: Stage) => !s.config && !s.catalog.isLoading
export function figures(s: Stage) {
  return s.config?.cast.map((c) => c.rig) ?? (practice(s) ? sampleRigs : [])
}

const ratio = ([w, h]: Sheet) =>
  w >= h ? (w / h).toFixed(1) + ' : 1' : '1 : ' + (h / w).toFixed(1)

export function Fabrics({ s, disabled }: { s: Stage; disabled: boolean }) {
  const tx = useText()
  const space = useSession()
  const { lost } = usePictures(space, picturesOf([s.take]))
  const upload = useImport()
  const worn = s.take.look.surfaces ?? []
  const parts = s.fabrics?.rig === s.take.rig ? s.fabrics.parts : undefined
  const stray =
    parts && worn.filter((w) => !parts.some((p) => p.part === w.part))
  function clear(gone: SurfacePicture[]) {
    s.change((take) => {
      const { surfaces = [], ...look } = take.look
      const kept = surfaces.filter((w) => !gone.includes(w))
      // An empty list is never stored. A shot without pictures keeps its earlier form.
      return { ...take, look: kept.length ? { ...look, surfaces: kept } : look }
    })
  }
  function patch(part: string, value: Partial<SurfacePicture>, group?: string) {
    s.change((take) => {
      const list = take.look.surfaces ?? []
      const old = list.find((w) => w.part === part)
      const item = old
        ? { ...old, ...value }
        : value.image
          ? { ...value, part, image: value.image }
          : null
      if (!item) return take
      const surfaces = old
        ? list.map((w) => (w === old ? item : w))
        : [...list, item]
      return { ...take, look: { ...take.look, surfaces } }
    }, group)
  }
  const other =
    s.config?.cast.find((c) => c.surfaces?.length)?.rig ??
    (practice(s) ? sampleRigs.at(-1) : undefined)
  return (
    <>
      <h4>{tx('pgFabric')}</h4>
      {!!stray?.length && (
        <output className="pg-flag">
          <span>{tx('pgFabricStray')}</span>
          <span className="pg-push" />
          <Button
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => clear(stray)}
          >
            {tx('pgFabricClear')}
          </Button>
        </output>
      )}
      {parts && !parts.length && (
        <>
          <p className="pg-help">
            {tx(other ? 'pgFabricOther' : 'pgFabricNone')}
          </p>
          {other && (
            <Button
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => s.change((t) => ({ ...t, rig: other }))}
            >
              {tx('pgFabricSwitch', { rig: other })}
            </Button>
          )}
        </>
      )}
      {!!parts?.length && <p className="pg-help">{tx('pgFabricHint')}</p>}
      {parts?.map(({ part, sheet, metal, rough }) => {
        const item = worn.find((w) => w.part === part)
        const name = named(part) ? tx(names[part]) : part
        return (
          <fieldset key={part} className="pg-fabric" aria-label={name}>
            <div className="pg-row">
              <span>{name}</span>
              <small>{ratio(sheet)}</small>
              <div className="pg-push" />
              <Tool
                label={tx('pgFabricReset') + ' · ' + name}
                disabled={disabled || !item}
                onClick={() => item && clear([item])}
              >
                <RotateCcw />
              </Tool>
            </div>
            <ChooseImage
              selected={item?.image ?? null}
              label={tx('pgFabricPick') + ' · ' + name}
              disabled={disabled || upload.isPending}
              onPick={(image) => image && patch(part, { image })}
              onFile={(file) =>
                upload.mutate([{ file }], {
                  onSuccess: ([asset]) => {
                    if (asset?.kind === 'image')
                      patch(part, { image: asset.id })
                  },
                })
              }
            />
            {item && lost.includes(item.image) && (
              <output className="pg-flag">{tx('pgFabricLost')}</output>
            )}
            {item && (
              <>
                <Tuner
                  s={s}
                  id={part + '-metal'}
                  label={tx('pgFabricMetal')}
                  value={item.metallic ?? metal}
                  min={0}
                  max={100}
                  suffix="%"
                  disabled={disabled}
                  write={(metallic, g) => patch(part, { metallic }, g)}
                />
                <Tuner
                  s={s}
                  id={part + '-rough'}
                  label={tx('pgFabricRough')}
                  value={item.roughness ?? rough}
                  min={0}
                  max={100}
                  suffix="%"
                  disabled={disabled}
                  write={(roughness, g) => patch(part, { roughness }, g)}
                />
              </>
            )}
          </fieldset>
        )
      })}
      <Problem reason={upload.error} dismiss={upload.reset} />
    </>
  )
}
