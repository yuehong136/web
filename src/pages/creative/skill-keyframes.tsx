import { DiamondPlus, DiamondMinus, Crosshair } from 'lucide-react'
import { Slider } from '@/components/ui/slider'
import type { SkillCamera } from '@/api/creative-recipes'
import { Tool, useText } from './common'
import { useTake } from './shoot-store'
import { aimAt, type Aim } from './take-window'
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
  const { points } = camera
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
  function add() {
    const gaps = points.slice(1).map((p, n) => p.at - points[n].at)
    const gap = Math.max(...gaps)
    if (points.length >= 8 || gap < 2) return
    const prior = gaps.indexOf(gap)
    const at = points[prior].at + Math.round(gap / 2)
    const { x, y, zoom } = aimAt(points, at)
    const next = [...points]
    next.splice(prior + 1, 0, {
      at,
      x: Math.round(x),
      y: Math.round(y),
      zoom: Math.round(zoom),
    })
    update({ ...camera, points: next })
    select(prior + 1)
  }
  function remove() {
    if (!inner) return
    update({ ...camera, points: points.filter((_, j) => j !== i) })
    select(i - 1)
  }
  const sliders = [
    [
      'at',
      'skTime',
      inner ? points[i - 1].at + 1 : 0,
      inner ? points[i + 1].at - 1 : 10000,
      100,
    ],
    ['zoom', 'skScale', 100, 250, 1],
    ['x', 'takeX', 0, 1000, 10],
    ['y', 'takeY', 0, 1000, 10],
  ] as const
  return (
    <>
      <div className="cs-line">
        <strong>{tx('skFrames', { amount: points.length })}</strong>
        <div className="cs-row">
          <Tool
            label={tx('takeAddKey')}
            onClick={add}
            disabled={points.length >= 8}
          >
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
      <ZoomGraph keys={keys} select={select} />
      {sliders.map(([field, label, min, max, unit]) => (
        <div className="cs-take-slider" key={field}>
          <span>{tx(label)}</span>
          <Slider
            aria-label={tx(label)}
            min={min}
            max={Math.max(max, min + 1)}
            step={1}
            disabled={min >= max || (field === 'at' && !inner)}
            value={[point[field]]}
            onValueChange={([n]) => {
              if (field === 'at' && !inner) return
              update({
                ...camera,
                points: points.map((p, j) =>
                  j === i ? { ...p, [field]: n } : p,
                ),
              })
            }}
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
