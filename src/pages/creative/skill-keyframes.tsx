import {
  DiamondPlus,
  DiamondMinus,
  Crosshair,
  LockKeyhole,
  LockKeyholeOpen,
  Timer,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import type { SkillCamera } from '@/api/creative-recipes'
import { Tool, useText } from './common'
import { useSetup, useTake } from './shoot-store'
import type { Aim } from './take-window'
import { Numeric } from './inspector'
import { seconds, tc } from './take-strip'
import {
  boundary,
  displayCurve,
  frameSlot,
  insertPoint,
  holdCandidate,
  releaseHold,
  reframe,
} from './skill-timing'
import { ZoomGraph } from './skill-stage'

type EditPoint = {
  camera: SkillCamera
  index: number
  select: (point: number) => void
  update: (move: SkillCamera) => void
  keys: Aim[]
}
export function KeyFrameEditor({
  camera,
  index,
  select,
  update,
  keys,
}: EditPoint) {
  const draft = useTake()
  const tx = useText()
  const start = useSetup((s) => s.range.start)
  const end = useSetup((s) => s.range.end)
  const { hold } = camera
  const points = displayCurve(camera, { start, end })
  const edge = boundary(camera)
  const i = Math.min(index, points.length - 1)
  const point = points[i]
  const inner = i > 0 && i < points.length - 1
  function jump(to: number) {
    select(to)
    const { start, end } = draft.getState().range
    draft
      .getState()
      .seek(start + Math.round((points[to].at * (end - start - 1)) / 10000))
  }
  const clip = useSetup((s) => !!s.source.clip)
  const candidate = keys.length
    ? holdCandidate(camera, { start, end })
    : undefined
  const maximum = end - start - points.length + 2
  const added = candidate && candidate.points.length > points.length
  const slot = clip ? frameSlot(points, i, { start, end }) : undefined
  const fixed =
    !inner ||
    !slot ||
    slot.locked ||
    (slot.min === slot.max && slot.at === slot.min)
  function changeLength(frames: number) {
    if (!hold) return
    update({ ...camera, hold: { ...hold, frames } })
    select(edge)
  }
  function move(n: number) {
    if (!slot || fixed) return
    const at = slot.position(n)
    if (hold && edge === i) {
      const frame = start + Math.round((at * (end - start - 1)) / 10000)
      changeLength(hold.edge === 'start' ? frame - start + 1 : end - frame)
    } else {
      update({
        ...camera,
        points: points.map((p, j) => (i === j ? { ...p, at } : p)),
      })
    }
  }
  const next =
    keys.length && insertPoint(points, { start, end, frame: start }, hold)
  function add() {
    const result = insertPoint(points, draft.getState().range, hold)
    if (!result) return
    update({ ...camera, points: result.points })
    select(result.index)
  }
  function remove() {
    if (!inner) return
    update({
      ...camera,
      hold: i === edge ? undefined : hold,
      points: camera.points.filter((_, j) => j !== i),
    })
    select(i - 1)
  }
  const sliders = [
    ['zoom', 'skScale', 100, 250, 1],
    ['x', 'takeX', 0, 1000, 10],
    ['y', 'takeY', 0, 1000, 10],
  ] as const
  return (
    <>
      <div className="cs-line">
        <strong>{tx('skFrames', { amount: points.length })}</strong>
        <div className="cs-row">
          <Tool label={tx('takeAddKey')} onClick={add} disabled={!next}>
            <DiamondPlus />
          </Tool>
          <Tool label={tx('takeDeleteKey')} onClick={remove} disabled={!inner}>
            <DiamondMinus />
          </Tool>
        </div>
      </div>
      <div className="sk-key-tabs">
        {points.map((_p, j) => (
          <button
            type="button"
            key={j}
            aria-pressed={i === j}
            aria-label={tx('skKey', { i: j + 1 })}
            onClick={() => jump(j)}
          >
            {j + 1}
          </button>
        ))}
      </div>
      <ZoomGraph keys={keys} select={select} hold={hold} />
      {hold ? (
        <div className="sk-pin">
          <div className="cs-line">
            <strong>
              <LockKeyhole />
              {tx(hold.edge === 'start' ? 'skLockedIn' : 'skLockedOut')}
            </strong>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => update(releaseHold(camera, { start, end }))}
            >
              <LockKeyholeOpen />
              {tx('skUnpin')}
            </Button>
          </div>
          {maximum >= 2 && (
            <div className="sk-timing">
              <Numeric
                key={'hold' + edge}
                label={tx('skHoldFrames')}
                value={hold.frames}
                min={2}
                max={maximum}
                change={changeLength}
              />
              <code>{tx('skSeconds', { seconds: seconds(hold.frames) })}</code>
            </div>
          )}
          <small>{tx('skHoldHelp')}</small>
        </div>
      ) : (
        candidate?.hold && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              update(candidate)
              select(boundary(candidate))
            }}
          >
            {added ? <Timer /> : <LockKeyhole />}
            {tx(added ? 'skAddHold' : 'skPinHold', {
              duration: seconds(candidate.hold.frames),
            })}
          </Button>
        )
      )}
      {slot && (
        <div className="sk-timing">
          <Numeric
            key={i}
            value={slot.at}
            label={tx('skPosition')}
            min={fixed ? slot.at : slot.min}
            max={fixed ? slot.at : slot.max}
            disabled={fixed}
            change={move}
          />
          <code title={tx('skTime')}>
            {tc(slot.at)} · {Math.round(point.at / 10) / 10}%
          </code>
          {!fixed && slot.min < slot.max && (
            <Slider
              aria-label={tx('skShiftTime')}
              aria-valuetext={tc(slot.at)}
              min={slot.min}
              max={slot.max}
              step={1}
              value={[Math.max(slot.min, Math.min(slot.at, slot.max))]}
              onValueChange={([n]) => move(n)}
            />
          )}
        </div>
      )}
      {sliders.map(([field, label, min, max, unit]) => (
        <div className="cs-take-slider" key={field}>
          <span>{tx(label)}</span>
          <Slider
            aria-label={tx(label)}
            min={min}
            max={max}
            step={1}
            value={[point[field]]}
            onValueChange={([n]) => update(reframe(camera, i, { [field]: n }))}
          />
          <code>{point[field] / unit}%</code>
        </div>
      ))}
      {!!keys.length && (
        <small className="sk-hint">
          <Crosshair />
          {tx('skStageEdit')}
        </small>
      )}
    </>
  )
}
