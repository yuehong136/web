import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Lock, LockOpen, RotateCcw, Type } from 'lucide-react'
import type { LayoutBoard } from '@/api/image-layouts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
import { layoutNs as key } from '@/pages/images/draft-bar'
import { place, type BoardProof } from '@/pages/images/layout-canvas'
import { immovable, layoutObjects } from '@/pages/images/layout-objects'
import type { StudioDraft } from '@/pages/images/use-studio-draft'

type Props = {
  draft: StudioDraft
  board: LayoutBoard
  proof?: BoardProof
  candidate: boolean
  target?: string
  select: (id: string) => void
}
export function Axis({
  label,
  value,
  change,
  min = 0,
  max = 100,
}: {
  label: string
  value: number
  change: (value: number) => void
  min?: number
  max?: number
}) {
  const percent = Math.round(value * 100)
  return (
    <div className="layout-axis">
      <span>{label}</span>
      <Slider
        min={min}
        max={max}
        step={1}
        value={[percent]}
        aria-label={label}
        onValueChange={([v]) => change(v / 100)}
      />
      <span>{percent + '%'}</span>
    </div>
  )
}
function Color({
  label,
  color,
  change,
  disabled = false,
}: {
  label: string
  color: string
  disabled?: boolean
  change: (value: string) => void
}) {
  const id = useId()
  return (
    <div className="layout-color" title={label}>
      <Input
        id={id}
        disabled={disabled}
        className="min-h-0 p-0"
        type="color"
        aria-label={label}
        value={color}
        onChange={(event) => change(event.target.value)}
      />
      <Label htmlFor={id} className="text-xs">
        {color.toUpperCase()}
      </Label>
    </div>
  )
}

function Headline({ draft, board }: Pick<Props, 'draft' | 'board'>) {
  const { t } = useTranslation()
  const { live, state } = draft
  const titles = live.output?.layers.filter((layer) => layer.text) ?? []
  const item = titles.find((layer) => layer.layer_id === live.headline_id)
  if (!item?.text) return null
  const id = item.layer_id
  const text = item.text
  const locked = live.locked.includes(id)
  const override = board.title !== null
  const name = t(key + 'board.' + board.id)
  const change = (changes: Partial<typeof text>) =>
    state.edit(
      { type: 'text', id, text: { ...text, ...changes } },
      'headline-' + id,
    )
  return (
    <section className="layout-fields">
      <div className="layout-row">
        <strong>
          <Type className="size-icon-sm" />
          {t(key + 'shared')}
        </strong>
        <Color
          color={text.color}
          disabled={locked}
          label={t(key + 'color')}
          change={(color) => change({ color })}
        />
      </div>
      {titles.length > 1 && (
        <Select value={id} onValueChange={draft.changeTitle}>
          <SelectTrigger aria-label={t(key + 'headline')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {titles.map((layer) => (
              <SelectItem key={layer.layer_id} value={layer.layer_id}>
                {layer.text?.value}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <Textarea
        aria-label={t(key + 'shared')}
        value={text.value}
        rows={2}
        maxLength={4096}
        disabled={locked}
        onChange={(event) => change({ value: event.target.value })}
        onBlur={() => state.edit({ type: 'commit' })}
      />
      <div className="layout-row">
        <span>
          {t(key + (override ? 'custom' : 'linked'), { board: name })}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={locked}
          onClick={() =>
            draft.patch(board.id, { title: override ? null : text.value })
          }
        >
          {t(key + (override ? 'inherit' : 'override'))}
        </Button>
      </div>
      {override && (
        <Input
          inputSize="sm"
          aria-label={t(key + 'custom', { board: name })}
          value={board.title ?? ''}
          disabled={locked}
          maxLength={4096}
          onChange={(event) =>
            draft.patch(board.id, { title: event.target.value })
          }
        />
      )}
    </section>
  )
}

function ObjectPosition({ draft, board, proof, target, select }: Props) {
  const { t } = useTranslation()
  const layers = layoutObjects(draft.live, board.id)
  const item = layers.find((layer) => layer.layer_id === target)
  if (!item || !target) return null
  const label = (id: string) =>
    layers.find((layer) => layer.layer_id === id)?.text ||
    t('studio.images.layerIndex', {
      index: layers.findIndex((layer) => layer.layer_id === id) + 1,
    })
  const locked = immovable(draft.live, target)
  const lockLabel = t(key + (locked ? 'unlock' : 'lock'), {
    layer: label(target),
  })
  const saved = board.positions.find((p) => p.layer_id === target)
  const rect = proof?.positions.find((p) => p.layer_id === target)
  const pos = saved ?? rect
  const apply = (name: 'x' | 'y' | 'scale', value: number) => {
    if (pos && !locked) place(draft, board, { ...pos, [name]: value })
  }
  return (
    <section className="layout-fields">
      <div className="layout-row">
        <strong>{t(key + 'object')}</strong>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={!saved || locked}
          onClick={() =>
            draft.patch(board.id, {
              positions: board.positions.filter((p) => p.layer_id !== target),
            })
          }
        >
          <RotateCcw />
          {t(key + 'auto')}
        </Button>
      </div>
      <div className="layout-row">
        <Select value={target} onValueChange={select}>
          <SelectTrigger
            aria-label={t(key + 'object')}
            className="min-w-0 flex-1 truncate"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {layers.map((layer) => (
              <SelectItem key={layer.layer_id} value={layer.layer_id}>
                <span className="flex min-w-0 items-center gap-space-xs">
                  {draft.live.template &&
                    immovable(draft.live, layer.layer_id) && (
                      <Lock className="size-icon-xs shrink-0 text-fg-muted" />
                    )}
                  <span className="truncate">{label(layer.layer_id)}</span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {draft.live.template ? (
          locked ? (
            <Lock className="size-icon-sm text-fg-muted" />
          ) : (
            <LockOpen className="size-icon-sm text-fg-muted" />
          )
        ) : (
          <Button
            size="icon-sm"
            type="button"
            variant={locked ? 'secondary' : 'outline'}
            aria-label={lockLabel}
            title={lockLabel}
            aria-pressed={locked}
            onClick={() => draft.state.toggleLock?.(target)}
          >
            {locked ? <Lock /> : <LockOpen />}
          </Button>
        )}
      </div>
      {locked ? (
        <p>
          {t(
            key +
              (draft.live.template
                ? draft.live.template.protected_ids.includes(target)
                  ? 'protectedObject'
                  : 'fixedText'
                : 'locked'),
          )}
        </p>
      ) : (
        pos && (
          <>
            <Axis
              label={t(key + 'scale')}
              value={pos.scale}
              min={10}
              max={400}
              change={(v) => apply('scale', v)}
            />
            <Axis
              label={t(key + 'x')}
              value={pos.x}
              change={(v) => apply('x', v)}
            />
            <Axis
              label={t(key + 'y')}
              value={pos.y}
              change={(v) => apply('y', v)}
            />
          </>
        )
      )}
      {proof?.error && board.positions.length > 0 && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            draft.patch(board.id, {
              positions: board.positions.filter((p) =>
                immovable(draft.live, p.layer_id),
              ),
            })
          }
        >
          {t(key + 'reset')}
        </Button>
      )}
    </section>
  )
}

function BackgroundFit({ draft, board, candidate }: Props) {
  const { t } = useTranslation()
  const flat = !draft.live.output
  const options: Array<LayoutBoard['fit']> = ['cover', 'contain']
  if (!flat && !candidate) {
    if (
      draft.live.output?.layers.some(
        (item) =>
          item.z_index &&
          item.mode === 'raster' &&
          item.visible &&
          item.opacity,
      )
    )
      options.unshift('follow')
    options.push('solid')
  }
  const fit = options.includes(board.fit) ? board.fit : 'cover'
  return (
    <section className="layout-fields">
      <strong>{t(key + (flat ? 'photo' : 'fit'))}</strong>
      {flat && <p>{t(key + 'flat')}</p>}
      <SegmentedControl
        fullWidth
        size="sm"
        value={fit}
        aria-label={t(key + 'fit')}
        onValueChange={(value) => draft.patch(board.id, { fit: value })}
        options={options.map((value) => ({
          value,
          label: t(key + 'mode.' + value),
        }))}
      />
      {fit === 'follow' && <p>{t(key + 'followHint')}</p>}
      {(fit === 'solid' || fit === 'contain') && (
        <div className="layout-row">
          <span>{t(key + 'matte')}</span>
          <Color
            color={board.color}
            label={t(key + 'matte')}
            change={(color) => draft.patch(board.id, { color })}
          />
        </div>
      )}
      {(fit === 'cover' || fit === 'contain') && (
        <>
          <Axis
            label={t(key + 'focusX')}
            value={board.focus_x}
            change={(focus_x) => draft.patch(board.id, { focus_x })}
          />
          <Axis
            label={t(key + 'focusY')}
            value={board.focus_y}
            change={(focus_y) => draft.patch(board.id, { focus_y })}
          />
        </>
      )}
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() =>
          draft.patch(
            board.id,
            {
              fit,
              color: board.color,
              focus_x: board.focus_x,
              focus_y: board.focus_y,
            },
            true,
          )
        }
      >
        {t(key + 'applyFit')}
      </Button>
    </section>
  )
}
export function LayoutControls(props: Props) {
  return (
    <>
      {!props.draft.live.template && <Headline {...props} />}
      <ObjectPosition {...props} />
      <BackgroundFit {...props} />
    </>
  )
}
