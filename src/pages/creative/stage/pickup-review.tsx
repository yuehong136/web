import { useMemo } from 'react'
import { BetweenHorizontalEnd, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { MotionWindow, Tracks } from '@/api/creative-performance'
import { useText } from '@/pages/creative/common'
import { keyed } from '@/pages/creative/stage/curves'
import { pickupReport } from '@/pages/creative/stage/junctions'
import type { Stage } from '@/pages/creative/stage/use-stage'
import { timecode } from '@/pages/creative/timeline'

export function PickupReview({
  s,
  span,
  tracks,
}: {
  s: Stage
  span: MotionWindow
  tracks: Tracks
}) {
  const tx = useText()
  const { current, take, subject } = s
  const report = useMemo(
    () => pickupReport(current, take, span, keyed(tracks)),
    [current, take, span, tracks],
  )
  const warn = report.mismatches.length > 0
  const jump = (f: number) => {
    s.pause()
    s.seek(f)
  }
  return (
    <div className="pg-joins" data-warn={warn}>
      <div className="pg-row">
        {warn ? <TriangleAlert /> : <BetweenHorizontalEnd />}
        <strong>
          {tx(
            !report.count
              ? 'pgStill'
              : warn
                ? 'pgJoinDrift'
                : report.cuts.length
                  ? 'pgJoinSafe'
                  : 'pgJoinFree',
          )}
        </strong>
        <div className="pg-push" />
        <code>{tx('pgTouched', { n: report.count })}</code>
      </div>
      <span>
        {timecode(subject.start + span.start)} –{' '}
        {timecode(subject.start + span.end - 1)}
      </span>
      <div className="pg-row">
        {(
          [
            ['pgFirstCut', span.start],
            ['pgJumpDelta', report.peak],
            ['pgLastCut', span.end - 1],
          ] as const
        ).map(([label, n]) => (
          <Button
            key={label}
            size="sm"
            variant="ghost"
            onClick={() => jump(n)}
            aria-pressed={n === s.frame}
            disabled={label === 'pgJumpDelta' && !report.count}
          >
            {tx(label)} <code>{n}</code>
          </Button>
        ))}
      </div>
    </div>
  )
}
