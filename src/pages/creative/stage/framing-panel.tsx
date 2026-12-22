import { useEffect, useState, type RefObject } from 'react'
import { Frame, ScanLine, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { useText } from '@/pages/creative/common'
import type { FramingRisk } from '@/pages/creative/stage/composition'
import type { Viewport } from '@/pages/creative/stage/viewport'
import type { Stage } from '@/pages/creative/stage/use-stage'

type Report = {
  take: Stage['take']
  aspect: number
  risks: FramingRisk[] | null
}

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
    [open, toggle] = useState(false),
    [result, keep] = useState<Report>()
  const { take, playing } = s
  const report =
    result?.take === take && result?.aspect === aspect ? result : undefined
  useEffect(() => {
    if (playing || report || take.frames > 144) return
    const check = view.current?.check(take, aspect)
    if (!check) return
    let request = 0
    const run = () => {
      try {
        const risks = check()
        if (risks === null) request = requestAnimationFrame(run)
        else if (risks) keep({ take, aspect, risks })
      } catch {
        keep({ take, aspect, risks: null })
      }
    }
    const timer = window.setTimeout(() => {
      request = requestAnimationFrame(run)
    }, 160)
    return () => {
      window.clearTimeout(timer)
      cancelAnimationFrame(request)
    }
  }, [report, take, aspect, playing, view])
  if (take.frames > 144) return null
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
  return (
    <Popover open={open} onOpenChange={toggle}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="pg-framing"
          data-warn={!!risks?.length}
          aria-label={tx('pgFrameCheck') + ' · ' + label}
          title={label}
        >
          {risks?.length ? <TriangleAlert /> : risks ? <Frame /> : <ScanLine />}
          <span>{label}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" className="w-72 max-w-[calc(100vw-2rem)]">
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
            <div className="flex max-h-44 flex-col gap-1 overflow-auto">
              {risks.map((r) => (
                <Button
                  key={r.start + r.target}
                  size="sm"
                  variant="outline"
                  className="justify-between"
                  onClick={() => {
                    s.pause()
                    s.pair(false)
                    s.view('shot')
                    s.guide('none')
                    s.bind(false)
                    s.seek(r.start)
                    toggle(false)
                  }}
                >
                  {tx(r.target === 'head' ? 'pgHairEdge' : 'pgPropEdge')}
                  <code>
                    {tx('pgLocalFrames', { a: r.start, b: r.end - 1 })}
                  </code>
                </Button>
              ))}
            </div>
          )}
          <p className="text-xs text-(--color-fg-muted)">
            {tx('pgFramingNote')}
          </p>
        </div>
      </PopoverContent>
    </Popover>
  )
}
