import { useMemo, useState } from 'react'
import { Pause, Play, Rotate3d, Undo2 } from 'lucide-react'
import { Slider } from '@/components/ui/slider'
import type { SkeletonSample } from '@/api/creative-stage'
import type { MotionWindow } from '@/api/creative-performance'
import { Tool, useText } from '@/pages/creative/common'
import { NumberField } from '@/pages/creative/stage/fields'
import type { Stage } from '@/pages/creative/stage/use-stage'
import './motion-source.css'

type XY = [number, number]
type View = 'three' | 'front' | 'side'
const views: Record<View, number> = { three: 0.92, front: 0, side: Math.PI / 2 }
const next = { three: 'side', side: 'front', front: 'three' } as const
const sides = [
  [3, 4, 5, 6, 7, 8, 9],
  [10, 11, 12, 13, 14, 15, 16],
] as const

// Keep a single orthographic scale across the entire source. A camera that follows
// the hips would hide backwards roots and sliding planted feet.
function plot({ samples }: SkeletonSample, view: View) {
  const c = Math.cos(views[view]),
    d = Math.sin(views[view])
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = 0,
    y1 = 0
  const data = samples.map((row) =>
    Array.from({ length: 17 }, (_, i): XY => {
      const x = row[i * 3] * c + row[i * 3 + 2] * d
      const y = row[i * 3 + 1]
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
      return [x, y]
    }),
  )
  const k = Math.min(246 / Math.max(1, x1 - x0), 105 / Math.max(1, y1 - y0))
  const base = 65 + ((y1 + y0) * k) / 2
  const points = data.map((row) =>
    row.map(([x, y]): XY => [135 + (x - (x0 + x1) / 2) * k, base - y * k]),
  )
  return {
    base,
    points,
    route: points.map((row) => row[0].map(Math.round).join(',')).join(' '),
  }
}

function Silhouette({ p, ghost = false }: { p: XY[]; ghost?: boolean }) {
  return (
    <g
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={ghost ? 1.5 : 2.3}
      fill="none"
      opacity={ghost ? 0.18 : 1}
    >
      <path
        stroke="currentColor"
        d={`M${p[0]}L${p[1]} ${p[2]} M${p[3]}L${p[10]} M${p[6]}L${p[13]}`}
      />
      <circle fill="currentColor" cx={p[2][0]} cy={p[2][1]} r={4.5} />
      {sides.map(([a, b, w, h, l, f, t], i) => (
        <g key={a} className={i ? 'pg-source-r' : 'pg-source-l'}>
          <path
            stroke="currentColor"
            d={`M${p[1]}L${p[a]} ${p[b]} ${p[w]} M${p[0]}L${p[h]} ${p[l]} ${p[f]} ${p[t]}`}
          />
          {!ghost &&
            [a, b, w, h, l, f, t].map((j) => (
              <circle
                key={j}
                fill="currentColor"
                cx={p[j][0]}
                cy={p[j][1]}
                r={j === w || j === f ? 3 : 1.8}
              />
            ))}
        </g>
      ))}
    </g>
  )
}

export function MotionSource({
  s,
  joints,
  span,
  start,
  end,
  last,
  range,
}: {
  s: Stage
  joints: SkeletonSample
  span: MotionWindow
  start: number
  end: number
  last: number
  range: (start: number, end: number) => void
}) {
  const tx = useText()
  const [view, rotate] = useState<View>('three')
  const { base, points, route } = useMemo(
    () => plot(joints, view),
    [joints, view],
  )
  const [first, final] = [span.start, span.end - 1]
  const frame = Math.min(final, Math.max(first, s.frame))
  const progress = (frame - first) / Math.max(1, final - first)
  const tick = progress * (points.length - 1)
  const idx = Math.floor(tick)
  const p = points[idx]
  const q = points[Math.min(idx + 1, points.length - 1)]
  const pose = p.map(([x, y], i): XY => [
    x + (q[i][0] - x) * (tick - idx),
    y + (q[i][1] - y) * (tick - idx),
  ])
  const description = tx('pgSourceSync', {
    from: Math.round(start + progress * (end - start)),
    to: frame,
  })
  return (
    <section aria-label={tx('pgSrcMonitor')} className="pg-source-scope">
      <div className="pg-row">
        <strong>{tx('pgSrcMonitor')}</strong>
        <span className="pg-push" />
        <span className="pg-source-l">{tx('pgSrcLeft')}</span>
        <span className="pg-source-r">{tx('pgSrcRight')}</span>
        <Tool label={tx('pgSrcView')} onClick={() => rotate(next[view])}>
          <Rotate3d />
        </Tool>
      </div>
      <svg
        className="pg-source-plot"
        viewBox="0 0 270 130"
        aria-label={description}
      >
        <title>{description}</title>
        <path d={`M4 ${base}H266`} stroke="currentColor" opacity=".35" />
        <polyline
          points={route}
          fill="none"
          stroke="currentColor"
          strokeDasharray="2 3"
          opacity=".6"
        />
        {idx > 1 && <Silhouette p={points[0]} ghost />}
        {idx < points.length - 2 && <Silhouette p={points.at(-1)!} ghost />}
        <Silhouette p={pose} />
      </svg>
      <div className="pg-row">
        {s.audition?.fit && (
          <Tool
            label={tx(s.playing ? 'pgPause' : 'pgSourcePlay')}
            onClick={s.play}
          >
            {s.playing ? <Pause /> : <Play />}
          </Tool>
        )}
        <Slider
          min={first}
          max={Math.max(first + 1, final)}
          disabled={final <= first}
          step={1}
          aria-label={tx('pgSrcSeek')}
          aria-valuetext={description}
          value={[frame]}
          onValueChange={([v]) => {
            s.pause()
            s.seek(v)
          }}
        />
        <code>{description}</code>
      </div>
      <div className="pg-source-crop">
        <span>{tx('pgSrcIn')}</span>
        <NumberField
          label={tx('pgSrcIn')}
          min={0}
          max={end - 1}
          value={start}
          pause={s.pause}
          commit={(v) => range(v, end)}
        />
        <span>{tx('pgSrcOut')}</span>
        <NumberField
          label={tx('pgSrcOut')}
          min={start + 1}
          max={last}
          value={end}
          pause={s.pause}
          commit={(v) => range(start, v)}
        />
        <Tool
          label={tx('pgSrcClear')}
          disabled={!start && end === last}
          onClick={() => range(0, last)}
        >
          <Undo2 />
        </Tool>
      </div>
    </section>
  )
}
