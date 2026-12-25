import { Plus, X } from 'lucide-react'
import type { FitResult, MotionRegion } from '@/api/creative-stage'
import type { MotionWindow } from '@/api/creative-performance'
import { Tool, useText } from '@/pages/creative/common'
import { NumberField } from '@/pages/creative/stage/fields'
import type { Stage } from '@/pages/creative/stage/use-stage'
import { FPS } from '@/pages/creative/timeline'

const maxHeld = 8
const reasons = {
  asked: 'pgKeptAsked',
  grip: 'pgKeptGrip',
  edit: 'pgKeptEdit',
  short: 'pgKeptShort',
} as const

// Steps are planned over a whole shot, so only what is above the hips can be
// taken over for a while.
export const grounded = (part: MotionRegion) =>
  part === 'body' || part === 'lower'
export const importParts = ['body', 'upper', 'arm_l', 'arm_r', 'lower'] as const
export const localParts = ['upper', 'arm_l', 'arm_r'] as const

export function clipHeld(held: MotionWindow[], span: MotionWindow) {
  return held
    .map((w) => ({
      start: Math.max(w.start, span.start),
      end: Math.min(w.end, span.end),
    }))
    .filter((w) => w.start < w.end)
}

export function speed(sourceSeconds: number, frames: number) {
  return sourceSeconds / (Math.max(1, frames - 1) / FPS)
}

export function HeldFrames({
  s,
  span,
  held,
  onChange,
}: {
  s: Stage
  span: MotionWindow
  held: MotionWindow[]
  onChange: (held: MotionWindow[]) => void
}) {
  const tx = useText()
  function patch(i: number, change: Partial<MotionWindow>) {
    onChange(held.map((w, j) => (j === i ? { ...w, ...change } : w)))
  }
  return (
    <section aria-label={tx('pgKeep')} className="pg-held">
      <div className="pg-row">
        <span>{tx('pgKeep')}</span>
        <span className="pg-push" />
        <Tool
          label={tx('pgKeepAdd')}
          disabled={held.length >= maxHeld}
          onClick={() => {
            s.pause()
            const from = Math.min(
              Math.max(s.frame - 6, span.start),
              Math.max(span.start, span.end - 12),
            )
            onChange([
              ...held,
              { start: from, end: Math.min(span.end, from + 12) },
            ])
          }}
        >
          <Plus />
        </Tool>
      </div>
      {held.map((w, i) => (
        // Rows have no identity beyond their place in this short list.
        <div key={i} className="pg-row">
          <NumberField
            label={tx('pgKeepFrom', { i: i + 1 })}
            min={0}
            max={w.end - 1}
            value={w.start}
            pause={s.pause}
            commit={(start) => patch(i, { start })}
          />
          <span>–</span>
          <NumberField
            label={tx('pgKeepTo', { i: i + 1 })}
            min={w.start}
            max={s.frames - 1}
            value={w.end - 1}
            pause={s.pause}
            commit={(end) => patch(i, { end: end + 1 })}
          />
          <Tool
            label={tx('pgKeepDrop', { i: i + 1 })}
            onClick={() => onChange(held.filter((_, j) => j !== i))}
          >
            <X />
          </Tool>
        </div>
      ))}
    </section>
  )
}

export function KeptReport({ s, fit }: { s: Stage; fit: FitResult }) {
  const tx = useText()
  if (!fit.kept?.length) return null
  return (
    <div className="pg-kept">
      <span>{tx('pgKeptTitle')}</span>
      {fit.kept.map((w) => (
        <button
          type="button"
          key={w.start}
          onClick={() => {
            s.pause()
            s.seek(w.start)
          }}
        >
          <code>{tx('pgPlantSpan', { from: w.start, to: w.end - 1 })}</code>
          <span>{tx(reasons[w.why])}</span>
        </button>
      ))}
    </div>
  )
}
