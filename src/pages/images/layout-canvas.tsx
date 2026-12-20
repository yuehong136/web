import { useRef, useState, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Frame, LoaderCircle, TriangleAlert } from 'lucide-react'
import type {
  BoardId,
  LayoutProof,
  LayoutBoard,
  Placement,
} from '@/api/image-layouts'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { layoutNs as key } from '@/pages/images/draft-bar'
import { immovable } from '@/pages/images/layout-objects'
import { ns } from '@/pages/images/work-feedback'
import { boardSizes, type StudioDraft } from '@/pages/images/use-studio-draft'

export type BoardProof = LayoutProof['boards'][number]
type Rect = BoardProof['positions'][number]
export function place(
  draft: StudioDraft,
  board: LayoutBoard,
  position: Placement,
) {
  if (immovable(draft.live, position.layer_id)) return
  const { layer_id, x, y, scale } = position
  draft.patch(board.id, {
    positions: [
      ...board.positions.filter((p) => p.layer_id !== layer_id),
      { layer_id, x, y, scale },
    ],
  })
}
function clamp(value: number, dimension: number) {
  const margin = Math.min(0.5, dimension / 2)
  return Math.max(margin, Math.min(1 - margin, value))
}
export function nudge(rect: Rect, dx: number, dy: number) {
  return {
    ...rect,
    x: clamp(rect.x + dx, rect.width),
    y: clamp(rect.y + dy, rect.height),
  }
}

export function LayoutMoveTarget({
  rect,
  format,
  manual,
  commit,
  edit,
}: {
  edit?: () => void
  rect: Rect
  format: BoardId
  manual?: Pick<Placement, 'x' | 'y' | 'scale'>
  commit: (value: Placement) => void
}) {
  const { t } = useTranslation()
  const start = useRef<
    | { x: number; y: number; width: number; height: number; pointer: number }
    | undefined
  >(undefined)
  const [drag, setDrag] = useState<Placement>()
  const position = { ...rect, ...manual }
  const box = drag ?? position
  const [width, height] = boardSizes[format]
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const origin = start.current
    if (!origin || origin.pointer !== e.pointerId) return
    return nudge(
      position,
      (e.clientX - origin.x) / origin.width,
      (e.clientY - origin.y) / origin.height,
    )
  }
  return (
    <button
      type="button"
      className="layout-target focus-ring"
      style={{
        width: rect.width * 100 + '%',
        height: rect.height * 100 + '%',
        left: box.x * 100 + '%',
        top: box.y * 100 + '%',
      }}
      aria-label={t(key + 'drag')}
      title={t(key + 'drag')}
      onDoubleClick={edit}
      onPointerDown={(event) => {
        const parent =
          event.currentTarget.parentElement?.getBoundingClientRect()
        if (!parent || !event.isPrimary || event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        start.current = {
          pointer: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          width: parent.width,
          height: parent.height,
        }
      }}
      onPointerMove={(event) => {
        if (start.current) setDrag(move(event))
      }}
      onPointerCancel={() => {
        setDrag(undefined)
        start.current = undefined
      }}
      onPointerUp={(event) => {
        const next = move(event)
        setDrag(undefined)
        start.current = undefined
        if (next && (next.x !== position.x || next.y !== position.y))
          commit(next)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && edit) {
          event.preventDefault()
          edit()
          return
        }
        if (!event.key.startsWith('Arrow')) return
        event.preventDefault()
        const amount = event.shiftKey ? 10 : 1
        const dx =
          event.key === 'ArrowLeft'
            ? -amount
            : event.key === 'ArrowRight'
              ? amount
              : 0
        const dy =
          event.key === 'ArrowUp'
            ? -amount
            : event.key === 'ArrowDown'
              ? amount
              : 0
        commit(nudge(position, dx / width, dy / height))
      }}
    >
      {drag && (
        <span>
          {Math.round(drag.x * width) + ' × ' + Math.round(drag.y * height)}
        </span>
      )}
    </button>
  )
}

export function layoutIssue(error: string) {
  return (
    key +
    'errors.' +
    ([
      'text_overflow',
      'text_overlap',
      'template_changed',
      'layer_outside',
      'empty_layout',
      'font_unavailable',
      'unsupported_glyph',
      'source_unavailable',
      'safe_area',
      'transparent',
      'invalid_geometry',
      'over_budget',
    ].includes(error)
      ? error
      : 'failed')
  )
}
const ratios = { square: '1:1', wide: '16:9', story: '9:16' }
type Props = {
  draft: StudioDraft
  board: LayoutBoard
  select: (id: BoardId) => void
  proof?: LayoutProof
  loading: boolean
  disabled: boolean
  choice?: 'original' | 'candidate'
  choose: (value: 'original' | 'candidate') => void
  target?: string
  focusField?: (id: string) => void
}
export function LayoutCanvas({
  draft,
  board,
  select,
  proof,
  loading,
  disabled,
  choice,
  choose,
  target,
  focusField,
}: Props) {
  const { t } = useTranslation()
  const [guides, show] = useState(false)
  const current = proof?.boards.find((item) => item.id === board.id)
  const rect = current?.positions.find((item) => item.layer_id === target)
  const fields = draft.live.template?.fields
  const [width, height] = boardSizes[board.id]
  const name = (id: BoardId) => t(key + 'board.' + id) + ' ' + ratios[id]
  return (
    <section
      className="work-canvas layout-stage"
      aria-label={t(key + 'boards')}
    >
      <div className="layout-tools">
        <span className="tabular-nums">{width + ' × ' + height + ' px'}</span>
        {choice && (
          <SegmentedControl
            size="sm"
            value={choice}
            onValueChange={choose}
            aria-label={t(key + 'background.compare')}
            options={[
              { value: 'original', label: t(key + 'background.original') },
              { value: 'candidate', label: t(key + 'background.new') },
            ]}
          />
        )}
        <Button
          type="button"
          size="sm"
          variant={guides ? 'secondary' : 'ghost'}
          aria-pressed={guides}
          title={t(key + 'safeHint')}
          onClick={() => show(!guides)}
        >
          <Frame />
          {t(key + 'safe')}
        </Button>
      </div>
      <div className="layout-viewport" aria-busy={loading}>
        {current?.png ? (
          <div
            className="layout-art drawing-transparency"
            style={{
              aspectRatio: width + '/' + height,
              width: 'min(100cqw, ' + (100 * width) / height + 'cqh)',
            }}
          >
            <img
              alt={name(board.id)}
              draggable={false}
              src={'data:image/png;base64,' + current.png}
            />
            {guides && <div className="layout-guide" />}
            {fields &&
              focusField &&
              !disabled &&
              current.positions.map((position) => {
                const field = fields.find(
                  (f) => f.layer_id === position.layer_id,
                )
                if (
                  !field ||
                  (position.layer_id === target &&
                    !immovable(draft.live, position.layer_id))
                )
                  return null
                const label = t(ns + 'template.focus', {
                  field: t(ns + 'template.role.' + field.role),
                  index: fields.indexOf(field) + 1,
                })
                return (
                  <button
                    key={position.layer_id}
                    type="button"
                    aria-label={label}
                    title={label}
                    className="layout-target template-target focus-ring"
                    style={{
                      width: position.width * 100 + '%',
                      height: position.height * 100 + '%',
                      left: position.x * 100 + '%',
                      top: position.y * 100 + '%',
                    }}
                    onClick={() => focusField(position.layer_id)}
                  />
                )
              })}
            {rect && !disabled && !immovable(draft.live, rect.layer_id) && (
              <LayoutMoveTarget
                key={board.id + rect.layer_id}
                rect={rect}
                edit={
                  fields?.some((field) => field.layer_id === rect.layer_id)
                    ? () => focusField?.(rect.layer_id)
                    : undefined
                }
                format={board.id}
                manual={board.positions.find(
                  (p) => p.layer_id === rect.layer_id,
                )}
                commit={(next) => place(draft, board, next)}
              />
            )}
          </div>
        ) : current?.error ? (
          <p
            role="alert"
            className="max-w-xs text-center text-sm text-danger-fg"
          >
            {t(layoutIssue(current.error))}
          </p>
        ) : null}
        {loading && (
          <output className="layout-progress">
            <LoaderCircle className="size-icon-sm animate-spin motion-reduce:animate-none" />
            {t(key + 'preparing')}
          </output>
        )}
      </div>
      <div className="layout-strip" aria-label={t(key + 'delivery.selection')}>
        {draft.live.boards.map((item) => {
          const preview = proof?.boards.find((b) => b.id === item.id)
          const label = name(item.id)
          return (
            <div
              key={item.id}
              className="layout-thumb"
              data-active={board.id === item.id}
            >
              <button
                type="button"
                aria-pressed={board.id === item.id}
                className="focus-ring"
                aria-label={label}
                onClick={() => select(item.id)}
              >
                <span className="layout-mini">
                  {preview?.png ? (
                    <img
                      alt=""
                      draggable={false}
                      src={'data:image/png;base64,' + preview.png}
                    />
                  ) : (
                    preview?.error && (
                      <TriangleAlert className="size-icon-md text-danger-fg" />
                    )
                  )}
                </span>
                <span className="layout-name">
                  {label}
                  {preview?.png && preview.error && (
                    <TriangleAlert
                      className="inline size-icon-sm text-danger-fg"
                      aria-label={t(layoutIssue(preview.error))}
                    />
                  )}
                  <small>{boardSizes[item.id].join(' × ')}</small>
                </span>
              </button>
              <Checkbox
                checked={item.selected}
                disabled={disabled}
                aria-label={t(key + 'delivery.include', { board: label })}
                onCheckedChange={(selected) =>
                  draft.patch(item.id, { selected })
                }
              />
            </div>
          )
        })}
      </div>
    </section>
  )
}
