import { useMemo } from 'react'
import { Diamond } from 'lucide-react'
import type { SkillCamera } from '@/api/creative-recipes'
import { useText } from './common'
import { aimAt, type Aim } from './take-window'
import { timecode } from './timeline'
import './skill-zoom.css'

export function ZoomPlot({
  keys,
  frame,
  hold,
  select,
}: {
  keys: Aim[]
  frame: number
  hold?: SkillCamera['hold']
  select: (index: number) => void
}) {
  const tx = useText()
  const first = keys[0]?.at ?? 0,
    last = keys[keys.length - 1]?.at ?? 0
  const top = Math.max(120, ...keys.map((k) => k.zoom))
  const y = (zoom: number) => 100 - ((zoom - 100) / (top - 100)) * 100
  const x = (frame: number) => (100 * (frame - first)) / (last - first)
  const line = useMemo(() => {
    if (keys.length < 2) return ''
    return Array.from({ length: last - first + 1 }, (_, i) => {
      const scaled = aimAt(keys, first + i).zoom
      return (
        (100 * i) / (last - first) +
        ',' +
        (100 - ((scaled - 100) / (top - 100)) * 100)
      )
    }).join(' ')
  }, [first, keys, last, top])
  if (keys.length < 2) return null
  return (
    <div className="sk-zoom">
      <div className="sk-zoom-label">
        <span>{tx('skCurve')}</span>
        <code>
          {timecode(frame).slice(3)} · {Math.round(aimAt(keys, frame).zoom)}%
        </code>
      </div>
      <div className="sk-graph">
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          {hold && (
            <rect
              x={hold.edge === 'start' ? 0 : x(last - hold.frames + 1)}
              y={0}
              width={x(first + hold.frames - 1)}
              height={100}
              fill="currentColor"
              opacity=".16"
            />
          )}
          <path
            d="M0 0 H100 M0 50 H100 M0 100 H100"
            stroke="var(--color-line)"
            strokeDasharray="3 4"
            vectorEffect="non-scaling-stroke"
            fill="none"
          />
          <polygon
            points={'0,100 ' + line + ' 100,100'}
            fill="currentColor"
            opacity=".09"
          />
          <polyline
            points={line}
            vectorEffect="non-scaling-stroke"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
          />
          <line
            x1={x(frame)}
            y1={-15}
            x2={x(frame)}
            y2={115}
            stroke="var(--color-fg-subtle)"
            vectorEffect="non-scaling-stroke"
            strokeWidth="1.5"
          />
        </svg>
        {keys.map((k, i) => (
          <button
            key={k.at}
            type="button"
            aria-pressed={frame === k.at}
            aria-label={tx('skKeyInfo', { frame: k.at, zoom: k.zoom })}
            style={{ left: x(k.at) + '%', top: y(k.zoom) + '%' }}
            onClick={() => select(i)}
          >
            <Diamond />
          </button>
        ))}
      </div>
    </div>
  )
}
