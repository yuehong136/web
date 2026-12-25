import { Switch } from '@/components/ui/switch'
import { useText } from '@/pages/creative/common'
import type {
  ActingScore,
  MotionPart,
  MotionRegion,
  MotionAlignment,
} from '@/api/creative-stage'
import type { PerformanceTake } from '@/api/creative-performance'
import { Menu, NumberField } from '@/pages/creative/stage/fields'
import {
  arrival,
  fitStop,
  stops,
  walks,
} from '@/pages/creative/stage/motion-ops'
import { grounded } from '@/pages/creative/stage/motion-takeover'

// Where the walk stops: where it always did, or at a frame of the director's
// that leaves the rest of the shot for what the body does standing.
export function StopFields({
  take,
  move,
  sampled = false,
  onChange,
}: {
  take: PerformanceTake
  move: Pick<ActingScore, 'action' | 'travel_cm' | 'arrive'>
  sampled?: boolean
  onChange: (arrive: number | undefined) => void
}) {
  const tx = useText()
  const range = stops(take, move, sampled)
  if (!range) return null
  const arrive = fitStop(take, move, move.arrive, sampled)
  const usual = arrival(take.frames, move.action)
  return (
    <>
      <span>{tx('pgStopWalk')}</span>
      <Menu
        label={tx('pgStopWalk')}
        value={arrive === undefined ? 'usual' : 'set'}
        items={['usual', 'set'] as const}
        format={(k) =>
          k === 'set'
            ? tx('pgStopSet')
            : move.action === 'cross'
              ? tx('pgStopUsual', { n: usual })
              : tx('pgStopWhole')
        }
        onChange={(k) =>
          onChange(
            k === 'usual'
              ? undefined
              : fitStop(take, move, Math.round(usual * 0.65), sampled),
          )
        }
      />
      {arrive !== undefined && (
        <>
          <span>{tx('pgStopFrame')}</span>
          <NumberField
            label={tx('pgStopFrame')}
            value={arrive}
            min={range.first}
            max={range.last}
            commit={onChange}
          />
        </>
      )}
    </>
  )
}

export function ScoreFields({
  take,
  value,
  onChange,
}: {
  take: PerformanceTake
  value: ActingScore
  onChange: (score: ActingScore) => void
}) {
  const tx = useText()
  const walk = walks(value.action)
  const table = ['cross', 'collect'].includes(value.action)
  // A longer way takes more steps, so it may move the earliest stop.
  const change = (next: ActingScore) =>
    onChange({ ...next, arrive: fitStop(take, next, next.arrive) })
  return (
    <div className="pg-setting">
      {walk && (
        <>
          <span>{tx('pgLead')}</span>
          <Menu
            label={tx('pgLead')}
            value={value.lead}
            items={['L', 'R'] as const}
            format={(v) => tx(v === 'L' ? 'pgPlantL' : 'pgPlantR')}
            onChange={(lead) => change({ ...value, lead })}
          />
        </>
      )}
      {(
        [
          [walk, 'travel_cm', 'pgTravel', 24, 118, 'cm'],
          [true, 'strength', 'pgStrength', 55, 120, '%'],
          [!walk || table, 'beat', 'pgEmphasis', 24, table ? 67 : 78, '%'],
          [value.action !== 'approach', 'facing', 'pgFacing', -28, 28, '°'],
        ] as const
      )
        .filter(([show]) => show)
        .map(([, k, label, min, max, unit]) => (
          <div key={k} className="pg-pair-field">
            <span>{tx(label)}</span>
            <NumberField
              min={min}
              max={max}
              label={tx(label)}
              unit={unit}
              value={value[k]}
              commit={(v) => change({ ...value, [k]: v })}
            />
          </div>
        ))}
      <StopFields
        take={take}
        move={value}
        onChange={(arrive) => onChange({ ...value, arrive })}
      />
    </div>
  )
}
export type Transfer<R extends MotionRegion = MotionPart> = {
  region: R
  mirror: boolean
  alignment: MotionAlignment
}
export const standard: Transfer = {
  region: 'body',
  mirror: false,
  alignment: 'source',
}
const alignmentLabels = {
  source: 'pgRootSource',
  start: 'pgRootStart',
  end: 'pgRootEnd',
} as const
const partLabels = {
  body: 'pgWholeBody',
  upper: 'pgUpperBody',
  lower: 'pgLowerBody',
  arm_l: 'pgArmL',
  arm_r: 'pgArmR',
} as const
export const parts = ['body', 'upper', 'lower'] as const
export function Parts<R extends MotionRegion>({
  value,
  items,
  canAlign = true,
  onChange,
}: {
  canAlign?: boolean
  items: readonly R[]
  value: Transfer<R>
  onChange: (body: Transfer<R>) => void
}) {
  const tx = useText()
  return (
    <div className="pg-setting">
      <span>{tx('pgPart')}</span>
      <Menu
        label={tx('pgPart')}
        items={items}
        value={value.region}
        format={(p) => tx(partLabels[p])}
        onChange={(region) =>
          onChange({
            ...value,
            region,
            alignment: grounded(region) ? value.alignment : 'source',
          })
        }
      />
      {canAlign && grounded(value.region) && (
        <>
          <span>{tx('pgRootPlacement')}</span>
          <Menu
            label={tx('pgRootPlacement')}
            value={value.alignment}
            items={['source', 'start', 'end'] as const}
            format={(k) => tx(alignmentLabels[k])}
            onChange={(alignment) => onChange({ ...value, alignment })}
          />
        </>
      )}
      <span>{tx('pgMirror')}</span>
      <Switch
        size="sm"
        aria-label={tx('pgMirror')}
        checked={value.mirror}
        onCheckedChange={(mirror) => onChange({ ...value, mirror })}
      />
    </div>
  )
}
