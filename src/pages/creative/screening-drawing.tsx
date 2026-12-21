import { useId, useState, type PointerEvent } from 'react'
import { useStore } from 'zustand'
import {
  ArrowUpRight,
  Check,
  Eye,
  EyeOff,
  MapPin,
  MousePointer2,
  Pencil,
  Square,
  Undo2,
} from 'lucide-react'
import type { Feedback, Mark } from '@/api/creative-reviews'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Tool, useText } from './common'
import {
  atFrame,
  hasDraft,
  brushCapacity,
  dragMark,
  inSpan,
  reviewPoint,
  validStroke,
  type ScreenStore,
} from './screening-model'

const palette = { amber: 'rvAmber', mint: 'rvMint', rose: 'rvRose' } as const
const tools = {
  move: [MousePointer2, 'rvMove'],
  pin: [MapPin, 'rvPin'],
  arrow: [ArrowUpRight, 'rvArrow'],
  box: [Square, 'rvBox'],
  draw: [Pencil, 'rvPen'],
} as const
const each = <T extends Record<string, unknown>>(v: T) =>
  Object.keys(v) as (keyof T & string)[]
export function Brushes({
  store,
  hidden: marksHidden,
  toggle,
  edit,
}: {
  store: ScreenStore
  hidden: boolean
  toggle: () => void
  edit: boolean
}) {
  const tx = useText()
  const color = useStore(store, (s) => s.color)
  const active = useStore(store, (s) => s.tool)
  const marks = useStore(store, (s) => s.marks)
  const locked = useStore(store, (s) => !!s.reply || s.posting)
  const full = brushCapacity(marks) < 4
  return (
    <div className="rv-brushes">
      {edit && (
        <>
          <SegmentedControl
            aria-label={tx('rvInk')}
            size="sm"
            iconOnly
            value={active}
            onValueChange={(tool) => {
              if (marksHidden) toggle()
              store.setState({ tool, playing: false })
            }}
            options={each(tools).map((value) => {
              const [Icon, label] = tools[value]
              return {
                value,
                icon: <Icon />,
                label: tx(label),
                disabled: value !== 'move' && (full || locked),
              }
            })}
          />
          <fieldset className="rv-inks" aria-label={tx('rvColor')}>
            {each(palette).map((k) => (
              <Tool
                key={k}
                label={tx(palette[k])}
                disabled={locked}
                active={color === k}
                onClick={() => {
                  if (marksHidden) toggle()
                  store.setState({
                    color: k,
                    tool: active === 'move' ? 'pin' : active,
                    playing: false,
                  })
                }}
              >
                <span data-ink={k}>{k === color && <Check />}</span>
              </Tool>
            ))}
          </fieldset>
          <Tool
            label={tx('rvUndo')}
            disabled={!marks.length || locked}
            onClick={() => store.setState({ marks: marks.slice(0, -1) })}
          >
            <Undo2 />
          </Tool>
          {full && <output>{tx('rvFull')}</output>}
        </>
      )}
      <Tool
        label={tx(marksHidden ? 'rvShow' : 'rvHide')}
        active={marksHidden}
        onClick={() => {
          store.setState({ tool: 'move' })
          toggle()
        }}
      >
        {marksHidden ? <EyeOff /> : <Eye />}
      </Tool>
    </div>
  )
}
function Stroke({
  mark,
  width,
  height,
}: {
  mark: Mark
  width: number
  height: number
}) {
  const uid = useId()
  const { points, tool, color } = mark
  const [x, y, u = x, v = y] = points.map(
    (n, i) => (n * (i % 2 ? height : width)) / 10000,
  )
  const [dx, dy] = [Math.abs(x - u), Math.abs(y - v)]
  return (
    <g
      data-ink={color}
      stroke="currentColor"
      strokeWidth={3}
      strokeLinejoin="round"
      strokeLinecap="round"
      fill="none"
    >
      {tool === 'pin' ? (
        <>
          <circle cx={x} cy={y} r={10} />
          <circle cx={x} cy={y} r={3} fill="currentColor" />
        </>
      ) : tool === 'box' ? (
        <rect x={Math.min(x, u)} y={Math.min(y, v)} width={dx} height={dy} />
      ) : tool === 'arrow' ? (
        <>
          <defs>
            <marker
              id={uid}
              markerWidth="6"
              markerHeight="6"
              refX="5.3"
              refY="3"
              orient="auto"
              stroke="none"
            >
              <path fill="currentColor" d="M0 0 L6 3 L0 6 L1.5 3 Z" />
            </marker>
          </defs>
          <line x1={x} y1={y} x2={u} y2={v} markerEnd={'url(#' + uid + ')'} />
        </>
      ) : (
        <polyline
          points={points
            .map((n, i) => (n * (i % 2 ? height : width)) / 10000)
            .join(' ')}
        />
      )}
    </g>
  )
}
type PenEvent = PointerEvent<SVGSVGElement>
export function Drawing({
  store,
  roots,
  ratio,
  edit,
  hidden: marksHidden,
}: {
  store: ScreenStore
  roots: Feedback[]
  ratio: number
  edit: boolean
  hidden: boolean
}) {
  const tx = useText()
  const frame = useStore(store, (s) => s.frame)
  const range = useStore(store, (s) => s.range)
  const marks = useStore(store, (s) => s.marks)
  const selected = useStore(store, (s) => s.selected)
  const active = useStore(store, (s) => s.tool)
  const locked = useStore(store, (s) => !!s.reply || s.posting)
  const [pending, set] = useState<{ mark: Mark; pid: number } | null>(null)
  const limit = brushCapacity(marks)
  const on = !marksHidden && !locked && edit && active !== 'move' && limit >= 4
  const width = ratio >= 1 ? 960 : 960 * ratio,
    height = ratio >= 1 ? 960 / ratio : 960
  const at = (e: PenEvent) =>
    reviewPoint(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect())
  const start = (e: PenEvent) => {
    if (!on || !e.isPrimary || e.button !== 0) return
    const s = store.getState()
    if (s.range && !inSpan(s.frame, s.range) && hasDraft(s)) {
      s.seek(s.range.start)
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    s.seek(s.frame)
    if (!s.range || !inSpan(s.frame, s.range))
      store.setState({ range: atFrame(s.frame) })
    set({
      pid: e.pointerId,
      mark: { color: s.color, points: at(e), tool: active },
    })
  }
  const move = (e: PenEvent, commit: boolean) => {
    if (!pending || e.pointerId !== pending.pid) return
    if (!on || active !== pending.mark.tool) {
      set(null)
      return
    }
    const mark = dragMark(pending.mark, at(e), limit)
    if (!commit) {
      set({ ...pending, mark })
      return
    }
    set(null)
    if (validStroke(mark)) store.setState({ marks: [...marks, mark] })
  }
  const strokes = roots.filter(
    (n) => inSpan(frame, n) && (n.id === selected || !n.resolved),
  )
  const visible = marksHidden
    ? []
    : [
        ...strokes.flatMap((n) => n.marks),
        ...(range && inSpan(frame, range) ? marks : []),
        ...(on && pending ? [pending.mark] : []),
      ]
  return (
    <svg
      className="rv-drawing"
      data-active={on}
      aria-label={tx('rvMarkSummary', { n: visible.length })}
      viewBox={[0, 0, width, height].join(' ')}
      preserveAspectRatio="none"
      onPointerDown={start}
      onPointerMove={(e) => move(e, false)}
      onPointerUp={(e) => move(e, true)}
      onLostPointerCapture={() => set(null)}
      onPointerCancel={() => set(null)}
    >
      {visible.map((mark, i) => (
        <Stroke key={i} mark={mark} width={width} height={height} />
      ))}
    </svg>
  )
}
