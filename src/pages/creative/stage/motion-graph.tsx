import { useMemo, useRef, type PointerEvent } from 'react'
import { shiftPoint } from '@/pages/creative/stage/pickup'
import { controls } from '@/api/creative-performance'
import { useText } from '@/pages/creative/common'
import { useSession } from '@/pages/creative/session'
import {
  activePickup,
  at,
  bound,
  effectiveKeys,
} from '@/pages/creative/stage/curves'
import {
  between,
  curve,
  display,
  laneName,
  level,
  pos,
} from '@/pages/creative/stage/axes'
import type { Stage } from '@/pages/creative/stage/use-stage'

type Drag = {
  id: number
  shot: string
  point?: number
  selection?: number
  start: [number, number]
}
export function MotionGraph({ s }: { s: Stage }) {
  const tx = useText()
  const { store } = useSession()
  const { take, lane, frame, frames } = s
  const active = effectiveKeys(take, lane)
  const locked = !s.editable || take.pins.includes(lane)
  const line = useMemo(() => curve(take, lane), [take, lane])
  const compare = s.duo ? (s.reference ?? s.current) : s.active && s.current
  const reference = useMemo(
    () => (compare ? curve(compare, lane) : null),
    [compare, lane],
  )
  const drag = useRef<Drag | null>(null)
  const [min, max] = controls[lane]
  const pct = (f: number) => pos(f, frames) + '%'
  const coords = (e: PointerEvent<HTMLDivElement>) => {
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect()
    return [
      Math.round(bound((e.clientX - left) / width, 0, 1) * (frames - 1)),
      Math.round(max - bound((e.clientY - top) / height, 0, 1) * (max - min)),
    ]
  }
  const start = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !e.isPrimary || drag.current) return
    const index = (e.target as Element).closest<HTMLElement>('[data-frame]')
      ?.dataset.frame
    const f = index !== undefined ? Number(index) : coords(e)[0]
    s.seek(f)
    drag.current = {
      id: e.pointerId,
      shot: s.id,
      start: [e.clientX, e.clientY],
    }
    if (e.shiftKey) drag.current.selection = f
    else if (index !== undefined && !locked) drag.current.point = f
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId || d.shot !== s.id) return
    const [f, v] = coords(e)
    if (d.selection !== undefined) {
      s.mark({ id: s.id, ...between(f, d.selection, frames) })
      s.seek(f)
    } else if (d.point === undefined) s.seek(f)
    else if (
      !locked &&
      Math.hypot(e.clientX - d.start[0], e.clientY - d.start[1]) >= 3
    ) {
      const old = d.point
      let moved = false
      const ok = s.change(
        (t) => {
          const updated = shiftPoint(t, s.selected, lane, old, f, v)
          moved = updated !== t
          return updated
        },
        'point-' + lane,
        f,
      )
      if (ok && moved) d.point = f
    }
  }
  const finish = () => {
    if (!drag.current) return
    drag.current = null
    store.setState({ group: null })
  }
  const ticks = Math.max(1, Math.ceil(frames / 24 / 8)) * 24
  const keyed = active.some((k) => k.frame === frame)
  return (
    <div className="pg-graph-wrap">
      {/* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Timing and value use both axes. A numeric frame field is available as well. */}
      <div
        className="pg-graph"
        role="slider"
        tabIndex={0}
        aria-label={tx('pgScrub')}
        aria-valuemin={0}
        aria-valuemax={frames - 1}
        aria-valuenow={frame}
        aria-valuetext={tx('pgFrame', { n: frame })}
        onKeyDown={(e) => {
          const dest: Record<string, number> = {
            Home: 0,
            End: frames - 1,
            ArrowLeft: frame - 1,
            ArrowRight: frame + 1,
            ArrowDown: frame - 1,
            ArrowUp: frame + 1,
            PageUp: frame + 24,
            PageDown: frame - 24,
          }
          if (Object.hasOwn(dest, e.key)) {
            e.preventDefault()
            s.seek(dest[e.key])
          }
          if (e.key.toLowerCase() === 'k' && !e.repeat && !locked) {
            e.preventDefault()
            s.toggleKey(lane)
          }
        }}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
      >
        {Array.from(
          { length: Math.ceil(frames / ticks) },
          (_, i) => i * ticks,
        ).map((n) => (
          <span key={n} className="pg-tick" style={{ left: pct(n) }}>
            {n / 24}s
          </span>
        ))}
        {s.selected && (
          <span
            className="pg-window"
            style={{
              left: pct(s.selected.start),
              right: 100 - pos(s.selected.end, frames) + '%',
            }}
          />
        )}
        {take.pickups?.map(
          (p, i) =>
            p.tracks[lane] && (
              <span
                className="pg-band"
                key={i}
                style={{
                  left: pct(p.start),
                  right: 100 - pos(p.end, frames) + '%',
                }}
              />
            ),
        )}
        <svg
          width="100%"
          height="100%"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {reference && (
            <polyline className="pg-reference" points={reference} />
          )}
          <polyline points={line} />
        </svg>
        <div className="pg-cursor" style={{ left: pct(frame) }} />
        {!keyed && (
          <span
            className="pg-dot-now"
            style={{
              left: pct(frame),
              top: level(lane, at(take, lane, frame)) + '%',
            }}
          />
        )}
        {active.map((k) => (
          <span
            key={k.frame}
            title={
              tx('pgAtKey', { name: tx(laneName(lane)), n: k.frame }) +
              ' · ' +
              display(lane, k.value)
            }
            data-frame={k.frame}
            data-current={k.frame === frame}
            data-local={!!activePickup(take, lane, k.frame)}
            style={{
              left: pct(k.frame),
              top: level(lane, k.value) + '%',
              cursor: locked ? 'pointer' : 'move',
            }}
          />
        ))}
      </div>
    </div>
  )
}
