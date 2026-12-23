import { useEffect, useRef, useState } from 'react'
import {
  Box,
  MoveHorizontal,
  MoveUpRight,
  ScanLine,
  ShieldAlert,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { useSession } from '@/pages/creative/session'
import { useText } from '@/pages/creative/common'
import { timecode } from '@/pages/creative/timeline'
import { pickContact } from '@/pages/creative/stage/contact-view'
import type { Stage } from '@/pages/creative/stage/use-stage'
import type { Clearance, SweepInput } from '@/pages/creative/stage/prop-sweep'
import {
  offsetTake,
  routes,
  type Route,
} from '@/pages/creative/stage/prop-offset'
import { sample } from '@/pages/creative/stage/curves'
import { laneName } from '@/pages/creative/stage/axes'

type Measured = { source: SweepInput; value: Clearance | null }

function useClearance(source?: SweepInput) {
  const [state, publish] = useState<Measured>()
  useEffect(() => {
    if (!source) return
    let current = true
    let worker: Worker | undefined
    function finish(value: Clearance | null) {
      if (!current || !source) return
      current = false
      worker?.terminate()
      publish({ source, value })
    }
    try {
      worker = new Worker(new URL('./prop-sweep.worker.ts', import.meta.url), {
        type: 'module',
      })
      worker.onerror = () => finish(null)
      worker.onmessageerror = () => finish(null)
      worker.onmessage = (event: MessageEvent<Clearance>) => finish(event.data)
      worker.postMessage(source)
    } catch {
      queueMicrotask(() => finish(null))
    }
    return () => {
      current = false
      worker?.terminate()
    }
  }, [source])
  return source && state?.source === source ? state.value : undefined
}

function segments(risk: number[]) {
  const spans: { first: number; last: number }[] = []
  for (const frame of risk) {
    const prev = spans.at(-1)
    if (prev && prev.last === frame - 1) prev.last = frame
    else spans.push({ first: frame, last: frame })
  }
  return spans
}

function RouteButton({
  plan,
  frames,
  apply,
}: {
  plan: Route
  frames: number
  apply: () => void
}) {
  const tx = useText()
  const Icon = plan.lane === 'orbX' ? MoveHorizontal : MoveUpRight
  const path = Array.from({ length: frames }, (_, i) => {
    const left = (i * 76) / Math.max(1, frames - 1)
    const y = 22 - 18 * Math.abs(sample(plan.keys, i) / plan.peak)
    return [left + 2, y].join(',')
  }).join(' ')
  return (
    <Button
      size="sm"
      variant="outline"
      className="h-auto w-full justify-start gap-2 px-2 py-2 text-left whitespace-normal"
      onClick={apply}
    >
      <Icon />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span>{tx('pgRouteWrite', { lane: tx(laneName(plan.lane)) })}</span>
        <span className="text-xs text-fg-muted tabular-nums">
          {tx('pgRoutePeak', { n: plan.keys.length, d: plan.peak })}
        </span>
      </span>
      <span className="h-6 w-20 shrink-0 text-accent-fg">
        <svg className="size-full" viewBox="0 0 80 24" aria-hidden>
          <path d="M2 22H78" stroke="currentColor" opacity=".24" />
          <polyline
            points={path}
            stroke="currentColor"
            strokeWidth="1.5"
            fill="none"
          />
          {plan.keys.map((k) => (
            <circle
              key={k.frame}
              cx={2 + (k.frame * 76) / Math.max(1, frames - 1)}
              cy={22 - 18 * Math.abs(k.value / plan.peak)}
              r="1.9"
              fill="currentColor"
            />
          ))}
        </svg>
      </span>
    </Button>
  )
}

export function PropCheck({
  s,
  probe,
  ready,
}: {
  s: Stage
  probe?: SweepInput
  ready: boolean
}) {
  const tx = useText()
  const { caps } = useSession()
  const [open, toggle] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  const [beside, place] = useState(false)
  const checked = useClearance(probe)
  const count = checked?.risk.length ?? 0
  const done = checked !== undefined && checked !== null
  const label = done
    ? count
      ? tx(s.take.contacts?.grasp ? 'pgLocalHint' : 'pgPropNear', { n: count })
      : tx('pgPropRoom')
    : tx(checked === null || (ready && !probe) ? 'pgNoCheck' : 'pgSweepBusy')
  const choices = open && checked ? routes(s.take, checked) : []
  const jump = (frame: number) => {
    s.pause()
    s.pair(false)
    s.guide('none')
    s.seek(frame)
    toggle(false)
  }
  const apply = (route: Route) => {
    if (!s.editable || !checked) return
    s.pause()
    const next = offsetTake(s.take, route)
    if (!next || !s.apply(next)) return
    s.mark(null)
    s.guide('none')
    s.track(route.lane)
    toggle(false)
  }
  const labelLong = tx('pgClearance') + ' · ' + label
  return (
    <Popover
      open={open}
      onOpenChange={(on) => {
        if (on) {
          s.pause()
          const right =
            anchor.current?.getBoundingClientRect().right ?? Infinity
          place(window.innerWidth - right > 374)
        }
        toggle(on)
      }}
    >
      <PopoverTrigger asChild>
        <button
          ref={anchor}
          type="button"
          className="pg-framing pg-prop"
          data-warn={!!count}
          aria-label={labelLong}
          title={labelLong}
        >
          {count ? <ShieldAlert /> : done ? <Box /> : <ScanLine />}
          <span>{label}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        aria-label={tx('pgClearance')}
        side={beside ? 'right' : 'top'}
        align={beside ? 'end' : 'center'}
        className="pg-frame-list w-[22rem] max-w-[calc(100vw-2rem)] overflow-y-auto"
      >
        <div className="flex flex-col gap-2 text-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-1">
            <strong>{tx('pgClearance')}</strong>
            <span
              className={
                count ? 'text-xs text-warning-fg' : 'text-xs text-fg-muted'
              }
            >
              {done ? tx('pgPropRatio', { n: count, frames: s.frames }) : label}
            </span>
          </div>
          <p className="text-xs leading-5 text-fg-muted">{tx('pgSweepHint')}</p>
          {checked && count > 0 && (
            <>
              <div className="flex max-h-32 flex-col gap-1 overflow-y-auto p-0.5">
                {segments(checked.risk).map(({ first, last }) => (
                  <Button
                    key={first}
                    size="sm"
                    variant="outline"
                    className="pg-frame-risk h-auto min-h-9 shrink-0 flex-col items-stretch gap-1 px-2 py-2"
                    data-here={s.frame >= first && s.frame <= last}
                    onClick={() => jump(first)}
                  >
                    <span className="flex flex-wrap items-center justify-between gap-1 text-xs tabular-nums">
                      <code>{timecode(s.subject.start + first)}</code>
                      <span className="text-fg-muted">
                        {tx('pgLocalFrames', { a: first, b: last })}
                      </span>
                    </span>
                    <span
                      className="relative h-1 overflow-hidden rounded-full bg-line"
                      aria-hidden
                    >
                      <span
                        className="absolute inset-y-0 bg-warning-solid"
                        style={{
                          left: (100 * first) / s.frames + '%',
                          width: (100 * (last + 1 - first)) / s.frames + '%',
                        }}
                      />
                    </span>
                  </Button>
                ))}
              </div>
              {s.editable &&
                (choices.length ? (
                  <>
                    <p className="text-xs leading-5">{tx('pgRouteHint')}</p>
                    {choices.map((plan) => (
                      <RouteButton
                        key={plan.lane}
                        plan={plan}
                        frames={s.frames}
                        apply={() => apply(plan)}
                      />
                    ))}
                  </>
                ) : (
                  <p className="text-xs">
                    {tx(s.take.contacts?.grasp ? 'pgWhenLift' : 'pgRouteKeep')}
                  </p>
                ))}
            </>
          )}
          {s.editable && s.take.contacts?.grasp && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                pickContact(s, { lane: 'grasp', index: 0 })
                toggle(false)
              }}
            >
              {tx('pgGoContact')}
            </Button>
          )}
          {s.editable &&
            !s.take.contacts?.grasp &&
            caps.planner &&
            s.source &&
            s.config?.choices.some((c) => c.rigs.includes(s.take.rig)) && (
              <Button
                size="sm"
                variant="ghost"
                className="whitespace-normal"
                onClick={() => {
                  s.pause()
                  s.expand(false)
                  s.revise({ target: 'pgPropOnly' })
                  s.track('orbX')
                  s.visit('pgAgent')
                  toggle(false)
                }}
              >
                {tx('pgPropTalk')}
              </Button>
            )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
