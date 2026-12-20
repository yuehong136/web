import {
  useId,
  useRef,
  useState,
  type PointerEvent,
  type KeyboardEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  GRID,
  type EditMark,
  type EditPoint,
  type EditTask,
} from '@/api/image-edits'
import {
  editNs as k,
  extendPath,
  moveMark,
  position,
  shape,
  type Tool,
} from './edit-geometry'
import './edit-overlay.css'

type Size = { width: number; height: number }
type Controls = {
  task: Pick<EditTask, 'mode' | 'marks'>
  locked: boolean
  blocked?: boolean
  hidden: boolean
  current: Tool
  width: number
  index: number
  capacity: boolean
  amount: number
  focus: (index: number) => void
  add: (mark: EditMark, edit?: boolean) => void
  remove: (index: number) => void
  replace: (index: number, mark: EditMark) => void
}

type Gesture = {
  kind: Tool
  points: EditPoint[]
  width: number
  index?: number
  pointer: number
  source: EditMark[]
  mode: string
}

function Path({
  mark,
  size,
  mask,
}: {
  mark: EditMark
  size: Size
  mask: boolean
}) {
  const points = mark.points.map((p) => ({
    x: (p.x * size.width) / GRID,
    y: (p.y * size.height) / GRID,
  }))
  const [a, b] = points
  const color = mask
    ? mark.kind === 'erase'
      ? 'black'
      : 'white'
    : 'var(--color-danger-solid)'
  const r = Math.min(size.width, size.height) * 0.019
  const width = (mark.width * Math.min(size.width, size.height)) / GRID
  if (mark.kind === 'box')
    return (
      <rect
        x={a.x}
        y={a.y}
        width={b.x - a.x}
        height={b.y - a.y}
        fill={mask ? color : 'none'}
        stroke={mask ? 'none' : color}
        strokeWidth={r / 4}
      />
    )
  if (mark.kind === 'pin')
    return (
      <circle
        cx={a.x}
        cy={a.y}
        r={r / 3}
        fill={color}
        stroke="var(--color-danger-on-solid)"
        strokeWidth={r / 10}
      />
    )
  if (mark.kind === 'arrow') {
    const angle = Math.atan2(b.y - a.y, b.x - a.x)
    return (
      <g stroke={color} strokeWidth={r / 4} strokeLinecap="round">
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
        {[-0.53, 0.53].map((d) => (
          <line
            key={d}
            x1={b.x}
            y1={b.y}
            x2={b.x - r * 1.3 * Math.cos(angle + d)}
            y2={b.y - r * 1.3 * Math.sin(angle + d)}
          />
        ))}
      </g>
    )
  }
  if (!b)
    return (
      <circle
        cx={a.x}
        cy={a.y}
        r={width / 2}
        fill={color}
        opacity={mask ? 1 : 0.55}
      />
    )
  return (
    <polyline
      points={points.map((p) => p.x + ',' + p.y).join(' ')}
      fill="none"
      stroke={color}
      strokeOpacity={mask ? 1 : 0.55}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  )
}

export function Markup({
  m,
  size,
  display,
}: {
  m: Controls
  size: Size
  display: number
}) {
  const { t } = useTranslation()
  const key = useId()
  const gesture = useRef<Gesture | undefined>(undefined)
  const [preview, setPreview] = useState<{ mark: EditMark; index: number }>()
  const list = m.task.marks
  const { locked, hidden, index, current, width, remove, replace, add } = m
  const onCanvasKey = (e: KeyboardEvent) => {
    if (
      locked ||
      hidden ||
      m.blocked ||
      e.nativeEvent.isComposing ||
      e.ctrlKey ||
      e.metaKey
    )
      return
    const delta = e.shiftKey ? 500 : 50
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-delta, 0],
      ArrowRight: [delta, 0],
      ArrowDown: [0, delta],
      ArrowUp: [0, -delta],
    }
    const selected = list[index]
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      const mark = shape(
        current,
        [
          { x: 4000, y: 4000 },
          { x: 6000, y: 6000 },
        ],
        width,
      )
      if (mark) add(mark, false)
    } else if (selected && (e.key === 'Backspace' || e.key === 'Delete')) {
      e.preventDefault()
      remove(index)
    } else if (selected && e.key in moves) {
      e.preventDefault()
      replace(index, moveMark(selected, ...moves[e.key]))
    }
  }
  const at = (e: PointerEvent<SVGSVGElement>) =>
    position(e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY)
  const clear = () => {
    gesture.current = undefined
    setPreview(undefined)
  }
  const draw = (e: PointerEvent<SVGSVGElement>, done = false) => {
    const g = gesture.current
    if (!g || g.pointer !== e.pointerId) return
    if (
      m.locked ||
      g.mode !== m.task.mode ||
      (g.source !== list && JSON.stringify(g.source) !== JSON.stringify(list))
    ) {
      clear()
      return
    }
    const tip = at(e)
    let mark: EditMark | undefined
    if (g.index !== undefined) {
      const a = g.points[0]
      mark = moveMark(list[g.index], tip.x - a.x, tip.y - a.y)
    } else {
      if (g.kind === 'brush' || g.kind === 'erase') {
        g.points = extendPath(g.points, tip, m.amount)
      } else g.points = [g.points[0], tip]
      mark = shape(g.kind, g.points, g.width)
    }
    if (done) {
      clear()
      if (!mark) return
      if (g.index === undefined) m.add(mark)
      else m.replace(g.index, mark)
    } else
      setPreview(mark ? { mark, index: g.index ?? list.length } : undefined)
  }
  const start = (e: PointerEvent<SVGSVGElement>) => {
    if (
      m.hidden ||
      m.locked ||
      !e.isPrimary ||
      e.button !== 0 ||
      gesture.current
    )
      return
    const badge =
      m.current === 'erase'
        ? null
        : (e.target as Element).closest<SVGElement>('[data-mark]')
    const index = badge ? Number(badge.dataset.mark) : undefined
    if (index === undefined && !m.capacity) return
    e.preventDefault()
    if (index !== undefined) m.focus(index)
    const svg = e.currentTarget
    svg.dataset.pointer = 'true'
    svg.focus({ preventScroll: true })
    svg.setPointerCapture(e.pointerId)
    gesture.current = {
      kind: m.current,
      index,
      pointer: e.pointerId,
      width: m.width,
      points: [at(e)],
      source: list,
      mode: m.task.mode,
    }
    draw(e)
  }
  const marks = preview
    ? [
        ...list.slice(0, preview.index),
        preview.mark,
        ...list.slice(preview.index + 1),
      ]
    : list
  return (
    <svg
      className="edit-overlay"
      data-enabled={!m.locked && !m.hidden}
      role="application"
      aria-label={t(k + 'canvas')}
      aria-describedby={key + '-hint'}
      tabIndex={m.locked ? -1 : 0}
      viewBox={'0 0 ' + size.width + ' ' + size.height}
      onBlur={(e) => delete e.currentTarget.dataset.pointer}
      onPointerDown={start}
      onPointerMove={(e) => draw(e)}
      onPointerUp={(e) => draw(e, true)}
      onLostPointerCapture={clear}
      onPointerCancel={clear}
      onKeyDown={(e) => {
        delete e.currentTarget.dataset.pointer
        if (e.key === 'Escape' && gesture.current) {
          e.preventDefault()
          e.stopPropagation()
          clear()
        } else onCanvasKey(e)
      }}
    >
      <desc id={key + '-hint'}>{t(k + 'keyboard')}</desc>
      {!m.hidden && (
        <MarkPaths
          marks={marks}
          strict={m.task.mode === 'strict'}
          size={size}
          display={display}
          active={preview?.index ?? m.index}
        />
      )}
    </svg>
  )
}

// Identical geometry on editable canvases and read-only consent thumbnails.
export function MarkPaths({
  marks,
  strict,
  size,
  display,
  active = -1,
}: {
  marks: EditMark[]
  strict: boolean
  size: Size
  display: number
  active?: number
}) {
  const key = useId()
  const box = Math.min(size.width, size.height)
  const radius = Math.max(
    box * 0.019,
    Math.min(box * 0.06, (11 * size.width) / display),
  )
  const paths = marks.map((mark, i) => (
    <Path key={i} mark={mark} size={size} mask={strict} />
  ))
  return (
    <>
      {strict ? (
        <>
          <defs>
            <mask
              id={key}
              maskUnits="userSpaceOnUse"
              x={0}
              y={0}
              width={size.width}
              height={size.height}
            >
              <rect width="100%" height="100%" fill="black" />
              {paths}
            </mask>
          </defs>
          <rect
            width="100%"
            height="100%"
            fill="var(--color-danger-solid)"
            fillOpacity=".5"
            mask={'url(#' + key + ')'}
          />
        </>
      ) : (
        paths
      )}
      {marks.map((mark, i) => {
        if (mark.kind === 'erase') return null
        const point = mark.points[0]
        const x = (point.x * size.width) / GRID
        const y = (point.y * size.height) / GRID
        const cx = Math.max(
          radius * 1.2,
          Math.min(size.width - radius * 1.2, x),
        )
        const cy = Math.min(
          size.height - radius * 1.2,
          y >= radius * 3.2 ? y - 2 * radius : y + 2 * radius,
        )
        const selected = i === active
        return (
          <g key={i} className="edit-pin" data-mark={i} aria-hidden>
            <line
              x1={cx}
              y1={cy}
              x2={x}
              y2={y}
              stroke="var(--color-danger-solid)"
              strokeWidth={radius * 0.16}
            />
            {selected && (
              <circle
                cx={cx}
                cy={cy}
                r={radius * 1.27}
                fill="var(--color-danger-solid)"
              />
            )}
            <circle
              cx={cx}
              cy={cy}
              r={radius}
              stroke="var(--color-danger-on-solid)"
              strokeWidth={radius * 0.13}
              fill="var(--color-danger-solid)"
            />
            <text
              x={cx}
              y={cy}
              textAnchor="middle"
              dominantBaseline="central"
              fill="var(--color-danger-on-solid)"
              fontSize={radius * 1.22}
              fontWeight="600"
            >
              {i + 1}
            </text>
          </g>
        )
      })}
    </>
  )
}
