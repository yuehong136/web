import { useState } from 'react'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from '@/components/ui/select'
import { bound } from '@/pages/creative/stage/curves'

export function Menu<V extends string>({
  label,
  items,
  value,
  onChange,
  disabled = false,
  format,
}: {
  label: string
  items: readonly V[]
  value: V
  onChange: (v: V) => void
  disabled?: boolean
  format: (v: V) => string
}) {
  return (
    <Select
      value={value}
      disabled={disabled}
      onValueChange={(v) => {
        const entry = items.find((k) => k === v)
        if (entry) onChange(entry)
      }}
    >
      <SelectTrigger className="pg-menu" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((k) => (
          <SelectItem key={k} value={k}>
            {format(k)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
export function NumberField({
  label,
  value,
  min,
  max,
  unit,
  commit,
  pause,
  disabled = false,
}: {
  label: string
  value: number
  min: number
  max: number
  unit?: string
  commit: (v: number) => void
  pause?: () => void
  disabled?: boolean
}) {
  const [draft, set] = useState<string | null>(null)
  return (
    <span className="pg-number">
      <Input
        type="number"
        inputSize="sm"
        step={1}
        aria-label={label}
        min={min}
        max={max}
        disabled={disabled}
        value={draft ?? Math.round(value)}
        onFocus={(e) => {
          pause?.()
          e.currentTarget.select()
        }}
        onChange={(e) => set(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            e.preventDefault()
            set(null)
            e.currentTarget.value = String(Math.round(value))
            e.currentTarget.blur()
          }
        }}
        onBlur={(e) => {
          const v = e.currentTarget.valueAsNumber
          set(null)
          if (disabled || !Number.isFinite(v) || draft === null) return
          const n = bound(Math.round(v), min, max)
          if (n !== Math.round(value)) commit(n)
        }}
      />
      {unit && <small>{unit}</small>}
    </span>
  )
}
