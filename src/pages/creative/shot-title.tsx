import { useRef, useState } from 'react'
import { Input } from '@/components/ui/input'

export function ShotTitle({
  id,
  title,
  locked,
  compact,
  update,
}: {
  id: string
  title: string
  locked: boolean
  compact?: boolean
  update: (value: string) => void
}) {
  const [draft, write] = useState<string>()
  const composition = useRef(false)
  const original = useRef(title)
  const change = (raw: string) => {
    write(raw)
    const value = raw.trim() || original.current
    if (!composition.current && value && value !== title) update(value)
  }
  return (
    <Input
      id={id}
      inputSize={compact ? 'sm' : undefined}
      disabled={locked}
      maxLength={120}
      value={draft ?? title}
      onFocus={() => {
        original.current = title
      }}
      onChange={(e) => change(e.target.value)}
      onCompositionStart={() => {
        composition.current = true
      }}
      onCompositionEnd={(e) => {
        composition.current = false
        change(e.currentTarget.value)
      }}
      onKeyDown={(e) => {
        if (
          e.key === 'Enter' &&
          !composition.current &&
          !e.nativeEvent.isComposing
        )
          e.currentTarget.blur()
      }}
      onBlur={(e) => {
        if (composition.current) {
          composition.current = false
          change(e.currentTarget.value)
        }
        write(undefined)
      }}
    />
  )
}
