import type { ReactNode } from 'react'
import { Slider } from '@/components/ui/slider'
import { useSession } from '@/pages/creative/session'
import { NumberField } from '@/pages/creative/stage/fields'
import type { Stage } from '@/pages/creative/stage/use-stage'

export function Tuner({
  s,
  label,
  id,
  value,
  min,
  max,
  suffix,
  write,
  disabled,
  select,
  children,
}: {
  s: Stage
  label: string
  id: string
  value: number
  min: number
  max: number
  suffix: string
  write: (value: number, group?: string) => void
  disabled: boolean
  select?: () => void
  children?: ReactNode
}) {
  const { store } = useSession()
  const n = Math.round(value)
  const focus = () => {
    s.pause()
    select?.()
  }
  return (
    <div className="pg-tuner" data-tracked={id === s.lane}>
      <div className="pg-row">
        {select ? (
          <button type="button" onClick={focus}>
            {label}
          </button>
        ) : (
          <span>{label}</span>
        )}
        <div className="pg-push" />
        {children}
        <NumberField
          label={label}
          min={min}
          max={max}
          value={n}
          unit={suffix}
          commit={(v) => write(v)}
          disabled={disabled}
          pause={focus}
        />
      </div>
      <Slider
        className="pg-tuning-slider"
        min={min}
        max={max}
        value={[n]}
        aria-label={label}
        aria-valuetext={n + suffix}
        disabled={disabled}
        onPointerDown={focus}
        onFocus={focus}
        onValueChange={([v]) => {
          if (v !== n) write(v, 'tune-' + id)
        }}
        onValueCommit={() => store.setState({ group: null })}
      />
    </div>
  )
}
