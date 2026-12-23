import { Switch } from '@/components/ui/switch'
import { useText } from '@/pages/creative/common'
import type {
  ActingScore,
  MotionPart,
  MotionAlignment,
} from '@/api/creative-stage'
import { Menu, NumberField } from '@/pages/creative/stage/fields'

export function ScoreFields({
  value,
  onChange,
}: {
  value: ActingScore
  onChange: (score: ActingScore) => void
}) {
  const tx = useText()
  const walk = ['walk', 'approach', 'cross'].includes(value.action)
  const table = ['cross', 'collect'].includes(value.action)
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
            onChange={(lead) => onChange({ ...value, lead })}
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
              commit={(v) => onChange({ ...value, [k]: v })}
            />
          </div>
        ))}
    </div>
  )
}
export type Transfer = {
  region: MotionPart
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
} as const
export function Parts({
  value,
  canAlign = true,
  onChange,
}: {
  canAlign?: boolean
  value: Transfer
  onChange: (body: Transfer) => void
}) {
  const tx = useText()
  return (
    <div className="pg-setting">
      <span>{tx('pgPart')}</span>
      <Menu
        label={tx('pgPart')}
        items={['body', 'upper', 'lower'] as const}
        value={value.region}
        format={(p) => tx(partLabels[p])}
        onChange={(region) =>
          onChange({
            ...value,
            region,
            alignment: region === 'upper' ? 'source' : value.alignment,
          })
        }
      />
      {canAlign && value.region !== 'upper' && (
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
