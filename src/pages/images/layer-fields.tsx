import isEqual from 'lodash/isEqual'
import { useId, useLayoutEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Image,
  Link2,
  Link2Off,
  RotateCcw,
  Type,
} from 'lucide-react'
import type {
  ArtworkSupport,
  LayerText,
  RasterLayer,
  VersionTarget,
} from '@/api/image-artworks'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  ModalContent,
  ModalRoot,
  ModalTitle,
  ModalDescription,
} from '@/components/ui/modal-primitives'
import { SegmentedControl } from '@/components/ui/segmented-control'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Textarea } from '@/components/ui/textarea'
import {
  useLayerPreview,
  useLayerTextSuggestion,
} from '@/hooks/use-artwork-request'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { identity, type LayerState } from '@/pages/images/layer-history'
import type { TextGuard } from '@/pages/images/use-version-guard'
import { ns, WorkError } from '@/pages/images/work-feedback'

type SetNumber = (value: number) => void
function Numeric({
  label,
  value,
  change,
  min,
  max,
  step = 1,
}: {
  label: string
  value: number
  change: SetNumber
  min: number
  max: number
  step?: number
}) {
  const [editing, set] = useState<string>()
  const id = useId()
  return (
    <Label className="work-number" htmlFor={id}>
      {label}
      <Input
        id={id}
        type="number"
        inputSize="sm"
        min={min}
        max={max}
        step={step}
        value={editing ?? Number(value.toFixed(2))}
        onChange={(e) => set(e.target.value)}
        onBlur={() => {
          if (
            editing !== undefined &&
            editing.trim() &&
            Number.isFinite(Number(editing))
          )
            change(Math.min(max, Math.max(min, Number(editing))))
          set(undefined)
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Enter') {
            e.preventDefault()
            e.currentTarget.blur()
          }
          if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            set(undefined)
          }
        }}
      />
    </Label>
  )
}

interface Props {
  target: VersionTarget
  item: RasterLayer
  fonts: ArtworkSupport['fonts']
  suggestions: boolean
  textGuard: TextGuard
  edit: LayerState['edit']
}

function TextDialog({
  item,
  fonts,
  suggestions,
  textGuard: { request, setTextChanged },
  target,
  edit,
  close,
}: Props & { close: () => void }) {
  const { t } = useTranslation()
  const {
    bounds: [x, y, r, b],
  } = item
  const height = b - y
  const suggestion = useLayerTextSuggestion(
    target.artwork_id,
    target.version_id,
    item.layer_id,
    suggestions,
  )
  const [initial] = useState<LayerText>(
    () =>
      item.text ?? {
        value: '',
        font_key: fonts[0].key,
        size_px: Math.max(
          1,
          Math.min(2048, Math.floor(Math.min(height * 0.58, (r - x) / 6))),
        ),
        line_height_px: Math.min(4096, height),
        color: '#222222',
        align: 'center',
      },
  )
  const [form, set] = useState(initial)
  const changed = !isEqual(initial, form)
  useLayoutEffect(() => {
    if (!changed) return
    setTextChanged(true)
    return () => setTextChanged(false)
  }, [changed, setTextChanged])
  const [composing, setComposing] = useState(false)
  const valid =
    !composing &&
    !!form.value.trim() &&
    Array.from(form.value).length <= 4096 &&
    fonts.some((font) => font.key === form.font_key)
  const preview = useDebouncedValue(valid ? form : undefined, 320)
  const current = valid && preview === form
  const face = useLayerPreview(
    target.artwork_id,
    target.version_id,
    item.layer_id,
    preview,
    current,
  )
  // Template text can start from an empty transparent source. Compare
  // the actual caption before and after editing, keeping raster reset separate.
  const original = useLayerPreview(
    target.artwork_id,
    target.version_id,
    item.layer_id,
    item.text ? initial : undefined,
  )
  const change = (value: Partial<LayerText>) => set({ ...form, ...value })
  return (
    <ModalRoot
      open
      onOpenChange={(open) => {
        if (!open) {
          if (changed) request(close)
          else close()
        }
      }}
    >
      <ModalContent className="flex max-w-lg flex-col gap-space-md p-space-lg">
        <ModalTitle className="text-base font-semibold">
          {t(ns + (item.text ? 'editText' : 'replaceText'))}
        </ModalTitle>
        <ModalDescription className="text-sm text-fg-muted">
          {t(ns + (item.text ? 'editTextHint' : 'textHint'))}
        </ModalDescription>
        <div className="work-text-proof">
          <div className="drawing-transparency">
            {original.url ? (
              <img
                src={original.url}
                alt={item.text ? initial.value : t(ns + 'raster')}
              />
            ) : original.error ? (
              <WorkError
                error={original.error}
                retry={() => void original.refetch()}
              />
            ) : (
              <span>{t('common.loading')}</span>
            )}
          </div>
          <div
            className="drawing-transparency"
            aria-busy={valid && (!current || (!face.url && !face.error))}
          >
            {current && face.url ? (
              <img src={face.url} alt={t(ns + 'preview')} />
            ) : (
              <span>
                {t(
                  valid && (!current || !face.error)
                    ? 'common.loading'
                    : ns + 'preview',
                )}
              </span>
            )}
          </div>
        </div>
        {suggestion.data && (
          <div className="flex min-w-0 items-center gap-space-sm text-xs">
            <span className="min-w-0 flex-1 truncate text-fg-muted" dir="auto">
              {suggestion.data}
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={form.value === suggestion.data}
              onClick={() => {
                if (suggestion.data) change({ value: suggestion.data })
              }}
            >
              {t(ns + 'useSuggestion')}
            </Button>
          </div>
        )}
        {suggestion.isError && (
          <p className="text-xs text-fg-muted">
            {t(ns + 'suggestionUnavailable')}
          </p>
        )}
        <Textarea
          rows={3}
          maxLength={4096}
          value={form.value}
          aria-label={t(ns + 'content')}
          placeholder={t(ns + 'content')}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={() => setComposing(false)}
          onChange={(e) => change({ value: e.target.value })}
        />
        <div className="flex items-center gap-space-xs">
          <Select
            value={form.font_key}
            onValueChange={(font_key) => change({ font_key })}
          >
            <SelectTrigger aria-label={t(ns + 'font')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {fonts.map((font) => (
                <SelectItem key={font.key} value={font.key}>
                  {font.family}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            type="color"
            aria-label={t(ns + 'color')}
            className="w-12 shrink-0 cursor-pointer p-space-2xs"
            value={form.color}
            onChange={(e) => change({ color: e.target.value })}
          />
          <SegmentedControl<LayerText['align']>
            value={form.align}
            iconOnly
            aria-label={t(ns + 'align')}
            onValueChange={(align) => change({ align })}
            options={[
              { value: 'left', label: t(ns + 'left'), icon: <AlignLeft /> },
              {
                value: 'center',
                label: t(ns + 'center'),
                icon: <AlignCenter />,
              },
              { value: 'right', label: t(ns + 'right'), icon: <AlignRight /> },
            ]}
          />
        </div>
        <div className="work-numbers">
          <Numeric
            label={t(ns + 'fontSize')}
            value={form.size_px}
            min={1}
            max={2048}
            change={(size) => change({ size_px: Math.round(size) })}
          />
          <Numeric
            label={t(ns + 'lineHeight')}
            value={form.line_height_px}
            min={1}
            max={4096}
            change={(height) => change({ line_height_px: Math.round(height) })}
          />
        </div>
        {current && face.error && <WorkError error={face.error} />}
        <div className="flex flex-wrap justify-end gap-space-xs">
          <Button type="button" variant="ghost" onClick={close}>
            {t('common.cancel')}
          </Button>
          {current && !!face.error && (
            <Button
              type="button"
              variant="outline"
              onClick={() => void face.refetch()}
            >
              {t('common.retry')}
            </Button>
          )}
          <Button
            type="button"
            disabled={!changed || !current || !face.url || !!face.error}
            onClick={() => {
              edit({ type: 'text', id: item.layer_id, text: form })
              close()
            }}
          >
            {t(ns + 'applyText')}
          </Button>
        </div>
      </ModalContent>
    </ModalRoot>
  )
}

export function LayerFields(props: Props) {
  const { t } = useTranslation()
  const { item, edit, fonts } = props
  const [text, setText] = useState(false)
  const [link, setLink] = useState(true)
  const { layer_id: id, transform: m } = item
  const move = (transform: Partial<typeof m>) =>
    edit({ type: 'move', id, transform })
  const scale = (axis: 'scale_x' | 'scale_y', v: number) => {
    const ratio = v / 100 / m[axis]
    move(
      link
        ? { scale_x: m.scale_x * ratio, scale_y: m.scale_y * ratio }
        : { [axis]: v / 100 },
    )
  }
  return (
    <div className="work-fields">
      <div className="flex items-center justify-between gap-space-xs text-xs font-medium">
        <span>{t(ns + 'opacity')}</span>
        <span className="tabular-nums">{Math.round(item.opacity * 100)}%</span>
      </div>
      <Slider
        value={[Math.round(item.opacity * 100)]}
        min={0}
        max={100}
        step={1}
        aria-label={t(ns + 'opacity')}
        onValueChange={([v]) =>
          edit({ type: 'opacity', id, opacity: v / 100 }, 'opacity-' + id)
        }
        onValueCommit={() => edit({ type: 'commit' })}
      />
      {!item.z_index ? (
        <p className="text-xs text-fg-muted">{t(ns + 'lockedBase')}</p>
      ) : (
        <>
          <div className="flex items-center gap-space-xs">
            <span className="mr-auto text-xs font-medium">
              {t(ns + 'position')}
            </span>
            <Button
              type="button"
              size="icon-sm"
              variant={link ? 'secondary' : 'ghost'}
              aria-label={t(ns + 'link')}
              title={t(ns + 'link')}
              aria-pressed={link}
              onClick={() => setLink(!link)}
            >
              {link ? <Link2 /> : <Link2Off />}
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={t(ns + 'resetPosition')}
              title={t(ns + 'resetPosition')}
              onClick={() => move(identity)}
            >
              <RotateCcw />
            </Button>
          </div>
          <div className="work-numbers">
            <Numeric
              label={t(ns + 'dx')}
              value={m.dx}
              min={-32768}
              max={32768}
              change={(dx) => move({ dx })}
            />
            <Numeric
              label={t(ns + 'dy')}
              value={m.dy}
              min={-32768}
              max={32768}
              change={(dy) => move({ dy })}
            />
            <Numeric
              label={t(ns + 'width')}
              value={m.scale_x * 100}
              min={1}
              max={1600}
              change={(v) => scale('scale_x', v)}
            />
            <Numeric
              label={t(ns + 'height')}
              value={m.scale_y * 100}
              min={1}
              max={1600}
              change={(v) => scale('scale_y', v)}
            />
          </div>
          <div className="work-angle">
            <Numeric
              label={t(ns + 'angle')}
              value={m.rotate_deg}
              min={-180}
              max={180}
              change={(rotate_deg) => move({ rotate_deg })}
            />
            <Slider
              min={-180}
              max={180}
              step={1}
              value={[Math.round(m.rotate_deg)]}
              aria-label={t(ns + 'rotation')}
              onValueChange={([rotate_deg]) =>
                edit(
                  { type: 'move', id, transform: { rotate_deg } },
                  'rotate-' + id,
                )
              }
              onValueCommit={() => edit({ type: 'commit' })}
            />
          </div>
          <div className="flex flex-wrap gap-space-xs">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!fonts.length}
              onClick={() => setText(true)}
            >
              <Type />
              {t(ns + (item.text ? 'editText' : 'replaceText'))}
            </Button>
            {item.text && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                title={t(ns + 'rasterHint')}
                onClick={() => edit({ type: 'text', id })}
              >
                <Image />
                {t(ns + 'raster')}
              </Button>
            )}
          </div>
          {!fonts.length && (
            <p className="text-xs text-fg-muted">
              {t(ns + 'errors.font_unavailable')}
            </p>
          )}
          {text && <TextDialog {...props} close={() => setText(false)} />}
        </>
      )}
    </div>
  )
}
