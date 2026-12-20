import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Hand,
  Lock,
  LockOpen,
  Layers2,
  Maximize,
  Minus,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  Type,
  Undo2,
} from 'lucide-react'
import type {
  ArtworkSupport,
  LayerOutput,
  RasterLayer,
  VersionTarget,
} from '@/api/image-artworks'
import { Button } from '@/components/ui/button'
import { useLayerPreview } from '@/hooks/use-artwork-request'
import { cn } from '@/lib/utils'
import { LayerFields } from '@/pages/images/layer-fields'
import { LayerOrder, SortableLayer } from '@/pages/images/layer-order'
import type { LayerState } from '@/pages/images/layer-history'
import type { TextGuard } from '@/pages/images/use-version-guard'
import { createLayerScene, type LayerScene } from '@/pages/images/layer-scene'
import { ns } from '@/pages/images/work-feedback'

interface EditorProps {
  target: VersionTarget
  state: LayerState
  support: ArtworkSupport
  locked: boolean
  original: LayerOutput
  status: string
  sorting: (active: boolean) => void
  textGuard: TextGuard
}

interface RowProps extends Omit<
  EditorProps,
  'original' | 'support' | 'status' | 'sorting' | 'textGuard'
> {
  item: RasterLayer
  sourceNumber: number
  top: boolean
  bottom: boolean
  asset: LayerScene['asset']
  flag: (id: string, error: boolean) => void
}
function LayerRow({
  item,
  sourceNumber,
  asset,
  flag,
  state,
  locked,
  top,
  bottom,
  target,
}: RowProps) {
  const { t } = useTranslation()
  const id = item.layer_id
  const index = item.z_index
  const { url, error, refetch } = useLayerPreview(
    target.artwork_id,
    target.version_id,
    id,
    item.text,
  )
  const [failedUrl, setFailedUrl] = useState<string>()
  const broken = !!url && url === failedUrl
  const failed = !!error || broken
  useLayoutEffect(() => {
    flag(id, failed)
    return () => flag(id, false)
  }, [failed, flag, id])
  const label =
    item.text?.value ??
    t(index ? 'studio.images.layerIndex' : 'studio.images.layerBase', {
      index: sourceNumber,
    })
  const selected = state.selected?.layer_id === id
  const frozen = state.locked.includes(id)
  const locking = t(ns + 'layout.' + (frozen ? 'unlock' : 'lock'), {
    layer: label,
  })
  useLayoutEffect(() => () => asset(id, null), [asset, id, url])
  const button = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (selected)
      button.current?.parentElement?.scrollIntoView?.({
        block: 'nearest',
        inline: 'nearest',
      })
  }, [selected])
  const content = (
    <>
      <Button
        type="button"
        disabled={locked || frozen}
        size="icon-sm"
        variant="ghost"
        aria-pressed={item.visible}
        title={t(ns + (item.visible ? 'hide' : 'show'), { layer: label })}
        aria-label={t(ns + (item.visible ? 'hide' : 'show'), { layer: label })}
        onClick={() => state.edit({ type: 'visibility', id })}
      >
        {item.visible ? <Eye /> : <EyeOff />}
      </Button>
      <button
        ref={button}
        type="button"
        className="work-layer-select focus-ring"
        title={label}
        aria-pressed={selected}
        disabled={locked}
        onClick={() => state.select(id)}
      >
        <span className="work-mini drawing-transparency">
          {url && !broken && (
            <img
              draggable={false}
              src={url}
              alt=""
              onLoad={(e) => asset(id, e.currentTarget)}
              onError={() => setFailedUrl(url)}
            />
          )}
        </span>
        {item.text && <Type className="size-icon-sm" />}
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {!index && <Lock className="size-icon-xs text-fg-muted" />}
      </button>
      {!!index && state.toggleLock && (selected || frozen) && (
        <Button
          type="button"
          size="icon-sm"
          variant={frozen ? 'secondary' : 'ghost'}
          title={locking}
          aria-label={locking}
          aria-pressed={frozen}
          disabled={locked}
          onClick={() => state.toggleLock?.(id)}
        >
          {frozen ? <Lock /> : <LockOpen />}
        </Button>
      )}
      {failed ? (
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label={t('common.retry')}
          onClick={() => {
            setFailedUrl(undefined)
            void refetch()
          }}
        >
          <RefreshCw />
        </Button>
      ) : null}
      {selected && !!index && !(top && bottom) && (
        <>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            disabled={
              locked ||
              top ||
              !state.allowed({ type: 'depth', id, direction: 1 })
            }
            aria-label={t(ns + 'up')}
            title={t(ns + 'up')}
            onClick={() => state.edit({ type: 'depth', id, direction: 1 })}
          >
            <ArrowUp />
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            disabled={
              locked ||
              bottom ||
              !state.allowed({ type: 'depth', id, direction: -1 })
            }
            aria-label={t(ns + 'down')}
            title={t(ns + 'down')}
            onClick={() => state.edit({ type: 'depth', id, direction: -1 })}
          >
            <ArrowDown />
          </Button>
        </>
      )}
    </>
  )
  return index && !(top && bottom) ? (
    <SortableLayer
      id={id}
      label={label}
      selected={selected}
      visible={item.visible}
      locked={locked || frozen}
    >
      {content}
    </SortableLayer>
  ) : (
    <div
      className="work-layer"
      data-active={selected}
      data-visible={item.visible}
    >
      {content}
    </div>
  )
}

export function LayerEditor({
  target,
  sorting,
  textGuard,
  status,
  state,
  locked,
  support,
  original,
}: EditorProps) {
  const { t } = useTranslation()
  const paper = useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const scene = useRef<LayerScene | null>(null)
  const [zoom, setZoom] = useState({ percent: 100, min: false, max: false })
  const [overlap, setOverlap] = useState(false)
  const [pan, setPan] = useState(false)
  const [loaded, setLoaded] = useState<Set<string>>(() => new Set())
  const [errors, setErrors] = useState<Set<string>>(() => new Set())
  const flag = useCallback((id: string, failed: boolean) => {
    setErrors((old) => {
      if (old.has(id) === failed) return old
      const ids = new Set(old)
      if (failed) ids.add(id)
      else ids.delete(id)
      return ids
    })
  }, [])
  const output = state.history?.current ?? original
  const asset = useCallback<LayerScene['asset']>((id, image) => {
    scene.current?.asset(id, image)
    setLoaded((prev) => {
      if (prev.has(id) === !!image) return prev
      const next = new Set(prev)
      if (image) next.add(id)
      else next.delete(id)
      return next
    })
  }, [])
  useLayoutEffect(() => {
    if (!host.current || !paper.current) return
    const view = createLayerScene(
      host.current,
      paper.current,
      (scale, min, max) => {
        const percent = Math.max(
          0.1,
          scale < 0.1 ? Math.round(scale * 1000) / 10 : Math.round(scale * 100),
        )
        setZoom((old) =>
          old.percent === percent &&
          old.min === scale <= min &&
          old.max === scale >= max
            ? old
            : { percent, min: scale <= min, max: scale >= max },
        )
      },
    )
    scene.current = view
    return () => {
      scene.current = null
      view.destroy()
    }
  }, [])
  useLayoutEffect(() => {
    scene.current?.update({
      output,
      pan,
      locked,
      frozen: state.locked,
      overlap: setOverlap,
      selected: state.selected?.layer_id,
      select: state.select,
      edit: state.edit,
    })
  }, [
    output,
    pan,
    locked,
    state.locked,
    state.selected,
    state.select,
    state.edit,
  ])
  const layers = [...output.layers].reverse()
  const numbers = new Map(
    original.layers
      .filter((item) => item.z_index)
      .map((item, i) => [item.layer_id, i + 1]),
  )
  const undo = (value: 'undo' | 'redo' | 'reset') =>
    state.edit(
      value === 'reset' ? { type: value, output: original } : { type: value },
    )
  return (
    <>
      <section className="work-canvas" aria-label={t(ns + 'canvas')}>
        <div className="work-tools">
          {overlap && !pan && (
            <Button
              size="sm"
              type="button"
              variant="secondary"
              disabled={locked}
              title={t(ns + 'layout.cycleHint')}
              onClick={() => scene.current?.cycle()}
            >
              <Layers2 />
              {t(ns + 'layout.cycle')}
            </Button>
          )}
          <Button
            variant="ghost"
            type="button"
            size="icon-sm"
            aria-label={t(ns + 'undo')}
            title={t(ns + 'undo')}
            disabled={
              locked ||
              !state.history?.past.length ||
              !state.allowed({ type: 'undo' })
            }
            onClick={() => undo('undo')}
          >
            <Undo2 />
          </Button>
          <Button
            variant="ghost"
            type="button"
            size="icon-sm"
            aria-label={t(ns + 'redo')}
            title={t(ns + 'redo')}
            disabled={
              locked ||
              !state.history?.future.length ||
              !state.allowed({ type: 'redo' })
            }
            onClick={() => undo('redo')}
          >
            <Redo2 />
          </Button>
          <Button
            variant="ghost"
            type="button"
            size="icon-sm"
            aria-label={t(ns + 'reset')}
            title={t(ns + 'reset')}
            disabled={
              locked ||
              !state.dirty ||
              !state.allowed({ type: 'reset', output: original })
            }
            onClick={() => undo('reset')}
          >
            <RotateCcw />
          </Button>
          <span className="work-size">
            {output.canvas.width} × {output.canvas.height}
          </span>
          <Button
            variant={pan ? 'secondary' : 'ghost'}
            size="icon-sm"
            type="button"
            aria-pressed={pan}
            title={t(ns + 'pan')}
            aria-label={t(ns + 'pan')}
            onClick={() => setPan(!pan)}
          >
            <Hand />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            type="button"
            aria-label={t(ns + 'smaller')}
            disabled={zoom.min}
            onClick={() => scene.current?.zoom('out')}
          >
            <Minus />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            type="button"
            title={t(ns + 'actualSize')}
            aria-label={t(ns + 'actualSize')}
            onClick={() => scene.current?.zoom('actual')}
          >
            {zoom.percent}%
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            type="button"
            aria-label={t(ns + 'larger')}
            disabled={zoom.max}
            onClick={() => scene.current?.zoom('in')}
          >
            <Plus />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            type="button"
            title={t(ns + 'fit')}
            aria-label={t(ns + 'fit')}
            onClick={() => {
              setPan(false)
              scene.current?.fit()
            }}
          >
            <Maximize />
          </Button>
        </div>
        <div className="work-viewport">
          <div className="work-paper drawing-transparency" ref={paper} />
          <div
            className={cn('work-stage focus-ring', pan && 'cursor-grab')}
            ref={host}
            role="application"
            aria-label={t(ns + 'nudge')}
            aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown"
          />
          {errors.size > 0 ? (
            <p className="work-loading" role="alert">
              {t(ns + 'previewError')}
            </p>
          ) : (
            loaded.size < layers.length && (
              <output className="work-loading">
                {t(ns + 'previews', {
                  count: loaded.size,
                  total: layers.length,
                })}
              </output>
            )
          )}
        </div>
        <output
          className="work-tip"
          data-status={!!status}
          title={status || undefined}
        >
          {status || t(ns + (pan ? 'panTip' : 'nudge'))}
        </output>
      </section>
      <aside className="work-panel" aria-label={t(ns + 'layerList')}>
        <h3 className="work-panel-title">
          {t(ns + 'layerList')}
          <span className="text-fg-muted">{layers.length}</span>
        </h3>
        <LayerOrder
          layers={layers}
          state={state}
          locked={locked}
          sorting={sorting}
        >
          <div className="work-layers">
            {layers.map((item, index) => (
              <LayerRow
                key={item.layer_id}
                top={!index}
                bottom={index === layers.length - 2}
                item={item}
                sourceNumber={numbers.get(item.layer_id) ?? 0}
                asset={asset}
                flag={flag}
                state={state}
                locked={locked}
                target={target}
              />
            ))}
          </div>
        </LayerOrder>
        {state.selected && (
          <fieldset
            disabled={locked || state.locked.includes(state.selected.layer_id)}
            className="min-w-0"
          >
            <LayerFields
              key={state.selected.layer_id}
              target={target}
              fonts={support.fonts}
              textGuard={textGuard}
              suggestions={support.text_suggestions === true}
              item={state.selected}
              edit={state.edit}
            />
          </fieldset>
        )}
      </aside>
    </>
  )
}
