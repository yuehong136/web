import { useEffect, useId, useRef, useState, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowUpRight,
  Brush,
  CircleDot,
  Eraser,
  Eye,
  EyeOff,
  Maximize,
  Minus,
  Plus,
  Redo2,
  SquareDashed,
  Undo2,
  Trash2,
} from 'lucide-react'
import { GRID, type EditMark, type EditPoint } from '@/api/image-edits'
import { DocumentImageFeedback } from '@/components/knowledge/document-image'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { useDocumentImage } from '@/hooks/use-document-image'
import {
  editNs as k,
  extendPath,
  moveMark,
  position,
  shape,
  supportsTool,
  tools,
  type Tool,
} from '@/pages/images/edit-geometry'
import type { Marks } from '@/pages/images/use-edit-marks'
import { ns } from '@/pages/images/work-feedback'

const icons = {
  pin: CircleDot,
  brush: Brush,
  box: SquareDashed,
  arrow: ArrowUpRight,
  erase: Eraser,
}
type Size = { width: number; height: number }
type Gesture = {
  kind: Tool
  points: EditPoint[]
  width: number
  index?: number
  pointer: number
  source: EditMark[]
  mode: string
}

function Toolbar({ m }: { m: Marks }) {
  const { t } = useTranslation()
  const ink = m.current === 'brush' || m.current === 'erase'
  const actions = [
    {
      icon: Undo2,
      label: ns + 'undo',
      run: () => m.undo(),
      disabled: m.locked || !m.history.past.length,
    },
    {
      icon: Redo2,
      label: ns + 'redo',
      run: () => m.undo(true),
      disabled: m.locked || !m.history.future.length,
    },
    {
      icon: m.hidden ? EyeOff : Eye,
      label: k + (m.hidden ? 'show' : 'hide'),
      run: () => m.hide(!m.hidden),
    },
    {
      icon: Trash2,
      label: k + 'clear',
      run: m.clear,
      disabled: m.locked || !m.task.marks.length,
    },
  ]
  return (
    <div className="edit-tools">
      <fieldset className="edit-row" aria-label={t(k + 'tools')}>
        {tools
          .filter((tool) => supportsTool(m.task.mode, tool))
          .map((tool) => {
            const Icon = icons[tool]
            const label = t(k + 'tool.' + tool)
            return (
              <Button
                key={tool}
                type="button"
                size="icon-sm"
                disabled={m.locked}
                aria-pressed={m.current === tool}
                title={label}
                aria-label={label}
                onClick={() => m.tool(tool)}
                variant={m.current === tool ? 'secondary' : 'ghost'}
              >
                <Icon />
              </Button>
            )
          })}
      </fieldset>
      <div className="edit-row">
        {actions.map(({ icon: Icon, label, run, disabled }) => (
          <Button
            key={label}
            size="icon-sm"
            type="button"
            variant="ghost"
            disabled={disabled}
            aria-label={t(label)}
            title={t(label)}
            onClick={run}
          >
            <Icon />
          </Button>
        ))}
      </div>
      {ink && (
        <div className="edit-width">
          <Slider
            value={[m.width]}
            min={50}
            max={4000}
            step={50}
            aria-label={t(k + 'width')}
            disabled={m.locked}
            aria-valuetext={m.width / 100 + '%'}
            onValueChange={([value]) => m.setWidth(value)}
          />
          <span>{m.width / 100 + '%'}</span>
        </div>
      )}
    </div>
  )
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

function Markup({
  m,
  size,
  display,
}: {
  m: Marks
  size: Size
  display: number
}) {
  const { t } = useTranslation()
  const key = useId()
  const gesture = useRef<Gesture | undefined>(undefined)
  const [preview, setPreview] = useState<{ mark: EditMark; index: number }>()
  const list = m.task.marks
  const strict = m.task.mode === 'strict'
  const box = Math.min(size.width, size.height)
  const radius = Math.max(
    box * 0.019,
    Math.min(box * 0.06, (11 * size.width) / display),
  )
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
  const paths = marks.map((mark, i) => (
    <Path key={i} mark={mark} size={size} mask={strict} />
  ))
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
        } else m.onCanvasKey(e)
      }}
    >
      <desc id={key + '-hint'}>{t(k + 'keyboard')}</desc>
      {!m.hidden && (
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
            const selected = i === (preview?.index ?? m.index)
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
      )}
    </svg>
  )
}

function Surface({ m, file }: { m: Marks; file: string }) {
  const { t } = useTranslation()
  const host = useRef<HTMLDivElement>(null)
  const [space, measure] = useState<Size>({ width: 0, height: 0 })
  const [size, loaded] = useState<Size>()
  const [broken, setBroken] = useState(false)
  const image = useDocumentImage({ kind: 'runtime', fileId: file })
  useEffect(() => {
    const node = host.current
    if (!node) return
    const observer = new ResizeObserver(([entry]) =>
      measure({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const scale = size
    ? Math.min(space.width / size.width, space.height / size.height) * m.zoom
    : 0
  const width = size ? size.width * scale : 0
  return (
    <div className="edit-viewport" ref={host}>
      {!image.objectUrl ? (
        <DocumentImageFeedback image={image} />
      ) : broken ? (
        <p role="alert">{t('common.documentImage.unavailable')}</p>
      ) : (
        <div
          className="edit-paper"
          style={{ width, height: size ? size.height * scale : 0 }}
        >
          <img
            src={image.objectUrl}
            alt={t(k + 'source')}
            draggable={false}
            onLoad={(e) =>
              loaded({
                width: e.currentTarget.naturalWidth,
                height: e.currentTarget.naturalHeight,
              })
            }
            onError={() => setBroken(true)}
          />
          {size && width > 0 && <Markup m={m} size={size} display={width} />}
        </div>
      )}
    </div>
  )
}

export function EditCanvas({ m, file }: { m: Marks; file: string }) {
  const { t } = useTranslation()
  const hint = !m.capacity
    ? 'limit'
    : m.hidden
      ? 'hidden'
      : m.task.mode === 'strict'
        ? 'strictHelp'
        : 'hint.' + m.current
  return (
    <div className="edit-stage">
      <Toolbar m={m} />
      <Surface m={m} file={file} key={file} />
      <div className="edit-status">
        <p>{t(k + hint)}</p>
        <div className="edit-row">
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={t(k + 'less')}
            disabled={m.zoom <= 1}
            onClick={() => m.setZoom(Math.max(1, m.zoom - 0.5))}
          >
            <Minus />
          </Button>
          <span className="tabular-nums">{Math.round(m.zoom * 100) + '%'}</span>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={t(k + 'more')}
            disabled={m.zoom >= 4}
            onClick={() => m.setZoom(Math.min(4, m.zoom + 0.5))}
          >
            <Plus />
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={t(ns + 'fit')}
            title={t(ns + 'fit')}
            onClick={() => m.setZoom(1)}
          >
            <Maximize />
          </Button>
        </div>
      </div>
    </div>
  )
}
