import { useEffect, useState, type RefObject } from 'react'
import {
  Crop,
  Frame,
  ScanLine,
  TriangleAlert,
  EyeOff,
  Aperture,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { useText } from '@/pages/creative/common'
import { timecode } from '@/pages/creative/timeline'
import type { FramingRisk } from '@/pages/creative/stage/composition'
import type { Viewport } from '@/pages/creative/stage/viewport'
import { PropCheck } from '@/pages/creative/stage/prop-check'
import type { Stage } from '@/pages/creative/stage/use-stage'

export function FramingPanel({
  s,
  view,
  aspect,
}: {
  s: Stage
  view: RefObject<Viewport | null>
  aspect: number
}) {
  const tx = useText(),
    [open, toggle] = useState(false)
  const { take, playing, scan: result, reportScan: keep } = s
  const asset = s.source?.asset
  const report =
    result?.take === take && result?.aspect === aspect && result.asset === asset
      ? result
      : undefined
  useEffect(() => {
    if (playing || report || take.frames > 144) return
    const check = view.current?.check(take, aspect)
    if (!check) return
    let request = 0
    const run = () => {
      try {
        const checked = check()
        if (checked === null) request = requestAnimationFrame(run)
        else if (checked) keep({ take, aspect, asset, ...checked })
      } catch {
        keep({ take, aspect, asset, risks: null, minimum: [] })
      }
    }
    const timer = window.setTimeout(() => {
      request = requestAnimationFrame(run)
    }, 160)
    return () => {
      window.clearTimeout(timer)
      cancelAnimationFrame(request)
    }
  }, [report, take, aspect, playing, view, asset, keep])
  if (take.frames > 144 || s.eye === 'orbit') return null
  const risks = report?.risks
  const label = risks?.length
    ? tx('pgFramingRisk', { n: risks.length })
    : tx(
        risks
          ? 'pgInFrame'
          : report
            ? 'pgNoCheck'
            : playing
              ? 'pgCheckPause'
              : 'pgChecking',
      )
  const go = (r: FramingRisk, select: boolean) => {
    s.pause()
    s.pair(false)
    s.view('shot')
    s.guide('none')
    s.bind(false)
    if (select && s.editable) s.mark({ id: s.id, start: r.start, end: r.end })
    s.seek(r.start)
    toggle(false)
  }
  return (
    <>
      {take.prop !== 'off' && (
        <PropCheck s={s} probe={report?.probe} ready={!!report} />
      )}
      <Popover open={open} onOpenChange={toggle}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="pg-framing"
            data-warn={!!risks?.length}
            aria-label={tx('pgFrameCheck') + ' · ' + label}
            title={label}
          >
            {risks?.length ? (
              <TriangleAlert />
            ) : risks ? (
              <Frame />
            ) : (
              <ScanLine />
            )}
            <span>{label}</span>
          </button>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          aria-label={tx('pgFrameCheck')}
          className="pg-frame-list w-[22rem] max-w-[calc(100vw-2rem)] overflow-y-auto"
        >
          <div className="flex flex-col gap-2 text-sm">
            <strong>{tx('pgFrameCheck')}</strong>
            <p>
              {risks?.length
                ? tx('pgScanFound', { n: take.frames })
                : risks
                  ? tx('pgScanSafe', { n: take.frames })
                  : label}
            </p>
            {!!risks?.length && (
              <div className="flex max-h-64 flex-col gap-2 overflow-y-auto p-0.5">
                {risks.map((r) => {
                  const here = r.start <= s.frame && s.frame < r.end
                  const issue =
                    r.target === 'head'
                      ? r.outside
                        ? 'pgHeadOut'
                        : 'pgHairEdge'
                      : r.outside
                        ? 'pgPropOut'
                        : 'pgPropEdge'
                  const stamp = timecode(s.subject.start + r.start)
                  const range = { a: r.start, b: r.end - 1 }
                  const Icon = r.outside ? EyeOff : Crop
                  return (
                    <div
                      key={r.start + r.target}
                      className="flex shrink-0 items-stretch gap-1.5"
                    >
                      <Button
                        size="sm"
                        variant="outline"
                        className="pg-frame-risk min-w-0 flex-1 flex-col items-stretch gap-1 px-2 py-2 text-left whitespace-normal"
                        data-here={here}
                        aria-description={
                          here ? tx('pgPlayheadHere') : undefined
                        }
                        onClick={() => go(r, false)}
                      >
                        <span className="flex items-center gap-1.5">
                          <Icon
                            className={
                              r.outside ? 'text-fg-muted' : 'text-warning-fg'
                            }
                          />
                          <span className="text-sm leading-tight">
                            {tx(issue)}
                          </span>
                        </span>
                        <span className="flex flex-wrap items-center justify-between gap-1 text-xs tabular-nums">
                          <code>{stamp}</code>
                          <span className="text-fg-muted">
                            {tx('pgLocalFrames', range)}
                          </span>
                        </span>
                        <span
                          aria-hidden
                          className="relative mt-0.5 block h-1 overflow-hidden rounded-full bg-line"
                        >
                          <span
                            className={
                              r.outside
                                ? 'pg-frame-mark absolute inset-y-0 bg-fg-muted'
                                : 'pg-frame-mark absolute inset-y-0 bg-warning-solid'
                            }
                            style={{
                              left: (100 * r.start) / take.frames + '%',
                              width:
                                (100 * (r.end - r.start)) / take.frames + '%',
                            }}
                          />
                          <span
                            className="absolute inset-y-0 w-0.5 bg-fg"
                            style={{
                              left: (100 * s.frame) / take.frames + '%',
                            }}
                          />
                        </span>
                      </Button>
                      {s.editable && (
                        <Button
                          size="sm"
                          variant="secondary"
                          className="max-w-20 px-2 text-xs whitespace-normal"
                          aria-label={tx('pgTakeRange', range)}
                          onClick={() => go(r, true)}
                        >
                          {tx('pgMarkEdge')}
                        </Button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
            <p className="text-xs text-fg-muted">{tx('pgFramingNote')}</p>
            {!!risks?.length && s.source && s.editable && (
              <Button
                size="sm"
                variant="outline"
                className="whitespace-normal"
                onClick={() => {
                  s.pause()
                  s.revise({ target: 'pgDolly' })
                  s.track('distance')
                  s.expand(false)
                  s.visit('pgAgent')
                  toggle(false)
                }}
              >
                <Aperture />
                {tx('pgDollyOpen')}
              </Button>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </>
  )
}
