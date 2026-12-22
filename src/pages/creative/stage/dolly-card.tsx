import { Aperture, ArrowLeftRight, ScanLine } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useText } from '@/pages/creative/common'
import { timecode } from '@/pages/creative/timeline'
import type { Stage } from '@/pages/creative/stage/use-stage'
import type { GateResult } from '@/pages/creative/stage/dolly'

function track(
  values: number[],
  x: (frame: number) => number,
  y: (cm: number) => number,
) {
  return values.map((d, i) => x(i).toFixed(2) + ',' + y(d).toFixed(2)).join(' ')
}

export function DollyCard({ s, check }: { s: Stage; check: GateResult }) {
  const tx = useText()
  const { blocked, guide, original, suggest } = check
  if (blocked || !guide || !original)
    return (
      <div className="flex flex-col gap-2">
        <p className="pg-help" role="status">
          {tx(blocked ?? 'pgNoCheck')}
        </p>
        {suggest && (
          <Button
            size="sm"
            variant="outline"
            className="whitespace-normal"
            onClick={() => {
              s.pause()
              s.mark({ ...suggest, id: s.id })
              s.seek(suggest.start)
            }}
          >
            <ArrowLeftRight />
            {tx('pgDollyExtend', { a: suggest.start, b: suggest.end - 1 })}
          </Button>
        )}
        {blocked === 'pgDollyWaiting' &&
          (s.playing || s.rest || s.eye === 'orbit' || s.compare) && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                s.pause()
                s.view('shot')
                s.bind(false)
                s.pair(false)
              }}
            >
              <ScanLine />
              {tx('pgFrameCheck')}
            </Button>
          )}
      </div>
    )
  const path = guide.minimum_cm
  const peak = Math.max(...path),
    index = path.indexOf(peak)
  const offset = s.selected?.start ?? 0
  const low = Math.min(...path, ...original) - 5,
    high = Math.max(peak, ...original) + 5
  const x = (i: number) => 2 + (i * 236) / (path.length - 1)
  const y = (cm: number) => 45 - ((cm - low) * 41) / (high - low)
  const stamp = timecode(s.subject.start + offset + index)
  const label = tx('pgDollyPeak', { cm: peak, time: stamp })
  return (
    <div className="flex flex-col gap-1.5 rounded-radius-md border border-line bg-fill-muted p-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-1 text-fg-muted">
          <Aperture className="size-icon-xs" />
          {tx('pgDollyOriginal')}
        </span>
        <span className="flex items-center gap-1 text-accent-fg">
          <i className="block h-0.5 w-3 bg-accent-solid" />
          {tx('pgDollyLimit')}
        </span>
      </div>
      <svg viewBox="0 0 240 48" aria-hidden="true" className="w-full">
        <polygon
          fill="var(--color-accent-soft)"
          points={`2,48 ${track(path, x, y)} 238,48`}
        />
        <polyline
          points={track(original, x, y)}
          fill="none"
          stroke="var(--color-fg-muted)"
          strokeDasharray="3 3"
          strokeWidth="1.5"
        />
        <polyline
          points={track(path, x, y)}
          fill="none"
          stroke="var(--color-accent-fg)"
          strokeWidth="1.5"
        />
        <circle
          cx={x(index)}
          cy={y(peak)}
          r="2.5"
          fill="var(--color-accent-fg)"
        />
      </svg>
      <Button
        variant="outline"
        size="sm"
        className="w-full flex-wrap justify-between text-xs whitespace-normal tabular-nums"
        aria-label={label}
        onClick={() => {
          s.pause()
          s.view('shot')
          s.bind(false)
          s.pair(false)
          s.seek(offset + index)
        }}
      >
        <span>{tx('pgDollyAt', { cm: peak })}</span>
        <code>{stamp}</code>
      </Button>
      <p className="pg-help">{tx('pgDollyGuide')}</p>
    </div>
  )
}
