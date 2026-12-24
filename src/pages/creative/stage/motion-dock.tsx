import {
  Footprints,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Diamond,
  DiamondPlus,
  DiamondMinus,
  LockKeyhole,
  LockKeyholeOpen,
  Pause,
  Play,
  Repeat1,
  Scissors,
  Spline,
  SkipBack,
  Undo2,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { channels, controls, type Keyframe } from '@/api/creative-performance'
import { Button } from '@/components/ui/button'
import { Tool, useText } from '@/pages/creative/common'
import { timecode } from '@/pages/creative/timeline'
import {
  activePickup,
  at,
  effectiveKeys,
  omitPickup,
  pin,
  used,
} from '@/pages/creative/stage/curves'
import { display, laneName, secondAt, unit } from '@/pages/creative/stage/axes'
import { NumberField, Menu } from '@/pages/creative/stage/fields'
import { MotionGraph } from '@/pages/creative/stage/motion-graph'
import type { Stage } from '@/pages/creative/stage/use-stage'
import { ContactLanes } from '@/pages/creative/stage/contact-lanes'
import './motion-dock.css'

const modes: Keyframe['ease'][] = ['smooth', 'linear', 'hold']
const easeLabels = {
  smooth: 'pgSmooth',
  linear: 'pgLinear',
  hold: 'pgHold',
} as const

function GraphTools({ s }: { s: Stage }) {
  const tx = useText()
  const { lane, take, frame } = s
  const keys = effectiveKeys(take, lane)
  const prev = keys.findLast((k) => k.frame < frame),
    next = keys.find((k) => k.frame > frame),
    current = keys.find((k) => k.frame === frame)
  const fixed = take.pins.includes(lane)
  const locked = fixed || !s.armed
  const prior = activePickup(take, lane, frame)
  const list = useMemo(
    () => Array.from(new Set([...used(take), ...channels])),
    [take],
  )
  const [lo, hi] = controls[lane]
  return (
    <div className="pg-track">
      <div className="pg-row">
        <Menu
          label={tx('pgAxis')}
          items={list}
          value={lane}
          format={(k) => tx(laneName(k))}
          onChange={s.track}
        />
        <Tool
          label={
            tx('pgCurve') +
            ' · ' +
            tx(fixed ? 'pgUnpin' : 'pgPin') +
            ' · ' +
            tx(laneName(lane))
          }
          active={fixed}
          disabled={!s.editable}
          onClick={() => s.change((t) => pin(t, lane))}
        >
          {fixed ? <LockKeyhole /> : <LockKeyholeOpen />}
        </Tool>
        <NumberField
          label={tx('pgCurve') + ' · ' + tx(laneName(lane))}
          unit={unit(lane)}
          value={at(take, lane, frame)}
          min={lo}
          max={hi}
          disabled={locked}
          pause={s.pause}
          commit={(v) => s.pose({ [lane]: v })}
        />
      </div>
      <div className="pg-row">
        <Tool
          label={tx('pgPrevKey')}
          disabled={!prev}
          onClick={() => prev && s.seek(prev.frame)}
        >
          <ChevronFirst />
        </Tool>
        <Tool
          label={tx(current ? 'pgDropKey' : 'pgKey')}
          shortcut="K"
          disabled={locked}
          active={!!current}
          onClick={() => s.toggleKey(lane)}
        >
          {current ? <DiamondMinus /> : <DiamondPlus />}
        </Tool>
        <Tool
          label={tx('pgNextKey')}
          disabled={!next}
          onClick={() => next && s.seek(next.frame)}
        >
          <ChevronLast />
        </Tool>
        {prior ? (
          <Tool
            label={tx('pgReveal')}
            disabled={locked}
            onClick={() => s.change((t) => omitPickup(t, prior, lane))}
          >
            <Undo2 />
          </Tool>
        ) : null}
        <Menu
          label={tx('pgEase')}
          items={modes}
          value={current?.ease ?? prev?.ease ?? 'smooth'}
          disabled={locked || !current}
          format={(k) => tx(easeLabels[k])}
          onChange={(mode) =>
            current && s.pose({ [lane]: current.value }, undefined, mode)
          }
        />
      </div>
    </div>
  )
}
function RangeTools({ s }: { s: Stage }) {
  const tx = useText()
  const w = s.selected
  return (
    <div className="pg-row pg-range">
      <Button
        size="sm"
        variant={w ? 'secondary' : 'ghost'}
        title={tx('pgLocal')}
        aria-label={tx(w ? 'pgRegion' : 'pgLocal')}
        onClick={() => {
          s.pause()
          s.mark({ id: s.id, ...secondAt(s.frame, s.frames, s.subject.start) })
        }}
      >
        <Scissors />
        <span>{tx(w ? 'pgRegion' : 'pgLocal')}</span>
      </Button>
      {w && (
        <>
          <NumberField
            label={tx('pgIn')}
            value={w.start}
            min={0}
            max={w.end - 1}
            pause={s.pause}
            commit={(start) => s.mark({ id: s.id, ...w, start })}
          />
          <span>–</span>
          <NumberField
            label={tx('pgOut')}
            value={w.end - 1}
            min={w.start}
            max={s.frames - 1}
            pause={s.pause}
            commit={(end) => s.mark({ id: s.id, ...w, end: end + 1 })}
          />
          <Tool label={tx('pgAll')} onClick={() => s.mark(null)}>
            <X />
          </Tool>
        </>
      )}
    </div>
  )
}

export function Curves({ s }: { s: Stage }) {
  return (
    <div className="pg-curves">
      <GraphTools s={s} />
      <MotionGraph s={s} />
    </div>
  )
}
export function MotionDock({ s }: { s: Stage }) {
  const tx = useText()
  const { frame, frames, subject, take, lane } = s
  const { toggle: toggleRef } = s.layout
  const stamp = timecode(subject.start + frame)
  const [override, setOverride] = useState<{ context: string; show: boolean }>()
  const context = [
    s.id,
    s.page,
    s.anchors.section,
    s.duo?.group ?? s.active?.job.id,
    !!s.audition,
  ].join('.')
  const show =
    !!s.take.contacts &&
    !s.layout.compact &&
    (override?.context === context
      ? override.show
      : s.page === 'pgMoves' || !!s.duo || !!s.active?.job.motion?.intent)
  const swap = () => setOverride({ context, show: !show })
  return (
    <section
      className="pg-dock"
      aria-label={tx(
        s.layout.compact ? 'timeline' : show ? 'pgAnchors' : 'pgCurve',
      )}
    >
      <div className="pg-shuttle">
        <div className="pg-row">
          <Tool
            label={tx('pgFirst')}
            disabled={!frame}
            onClick={() => s.seek(0)}
          >
            <SkipBack />
          </Tool>
          <Tool
            label={tx('pgPrev')}
            shortcut="←"
            disabled={!frame}
            onClick={() => s.seek(frame - 1)}
          >
            <ChevronLeft />
          </Tool>
          <Tool
            label={tx(s.playing ? 'pgPause' : 'pgPlay')}
            variant="default"
            onClick={s.play}
            shortcut="Space"
          >
            {s.playing ? <Pause /> : <Play />}
          </Tool>
          <Tool
            label={tx('pgNext')}
            shortcut="→"
            disabled={frame === frames - 1}
            onClick={() => s.seek(frame + 1)}
          >
            <ChevronRight />
          </Tool>
          <Tool
            label={tx('pgLoop')}
            active={s.loop}
            onClick={() => {
              s.pause()
              s.repeat(!s.loop)
            }}
          >
            <Repeat1 />
          </Tool>
        </div>
        <div className="pg-row pg-counter">
          <code>{stamp}</code>
          <NumberField
            label={tx('pgScrub')}
            min={0}
            max={frames - 1}
            value={frame}
            pause={s.pause}
            commit={s.seek}
          />
          <code>/ {frames - 1}</code>
        </div>
        <span className="pg-push" />
        {!!s.take.contacts && !s.layout.compact && !s.immersive && (
          <Tool
            label={tx(show ? 'pgCurve' : 'pgSeePlants')}
            active={show}
            onClick={swap}
          >
            <Footprints />
          </Tool>
        )}
        <div className="pg-row pg-lane-count" title={tx('pgCurveTip')}>
          <Diamond />
          <span>{tx(laneName(lane))}</span>
          <code>{display(lane, at(take, lane, frame))}</code>
        </div>
        {s.layout.compact && !s.immersive && (
          <Tool
            ref={toggleRef}
            label={tx('pgCurve')}
            aria-expanded={s.layout.editor && s.panel}
            active={s.layout.editor && s.panel}
            onClick={() => {
              s.pause()
              s.layout.setEditor(!s.layout.editor || !s.panel)
              s.inspect(true)
              s.list(false)
            }}
          >
            <Spline />
          </Tool>
        )}
        <RangeTools s={s} />
      </div>
      <nav className="pg-reel" aria-label={tx('pgSwitch')}>
        {s.timeline.video.map((v, i) => (
          <button
            type="button"
            key={v.clip.id}
            style={{ flexGrow: v.clip.frames }}
            aria-current={v.clip.id === s.id}
            title={v.shot.title}
            onClick={() => s.pick(v)}
          >
            <code>{String(i + 1).padStart(2, '0')}</code>
            <span>{v.shot.title}</span>
            {v.clip.id === s.id && (
              <span
                className="pg-fill"
                style={{ width: ((frame + 1) * 100) / frames + '%' }}
              />
            )}
          </button>
        ))}
      </nav>
      {show ? (
        <ContactLanes s={s} curves={swap} />
      ) : (
        !s.layout.compact && <Curves s={s} />
      )}
    </section>
  )
}
