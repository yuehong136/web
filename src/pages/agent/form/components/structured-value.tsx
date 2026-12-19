import { useState, type ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { FormControl } from '@/components/ui/form'
import { Textarea } from '@/components/ui/textarea'

export function constantDefault(type?: string): unknown {
  if (type === 'boolean') return false
  if (type === 'number') return 0
  if (type === 'object') return {}
  if (type?.toLowerCase().startsWith('array')) return []
  return ''
}

function decode(text: string, array: boolean) {
  try {
    const value: unknown = JSON.parse(text)
    if (
      value !== null &&
      typeof value === 'object' &&
      Array.isArray(value) === array
    )
      return value
  } catch {
    // A partial draft must not replace the last typed value in the canvas.
  }
  return undefined
}

type Props = Omit<ComponentProps<typeof Textarea>, 'onChange' | 'value'> & {
  value: unknown
  array?: boolean
  onChange: (value: object) => void
}

export function StructuredValue({
  value,
  onChange,
  array = false,
  ...props
}: Props) {
  const { t } = useTranslation()
  const [text, setText] = useState(() =>
    typeof value === 'string'
      ? value
      : JSON.stringify(value ?? (array ? [] : {}), null, 2),
  )
  const invalid = !decode(text, array)
  return (
    <>
      <FormControl>
        <Textarea
          {...props}
          rows={4}
          spellCheck={false}
          value={text}
          aria-invalid={invalid}
          onChange={(event) => {
            const draft = event.target.value
            setText(draft)
            const parsed = decode(draft, array)
            if (parsed) onChange(parsed)
          }}
        />
      </FormControl>
      {invalid && (
        <p role="alert" className="text-xs text-danger-fg">
          {t(array ? 'flow.arrayDraftInvalid' : 'flow.objectDraftInvalid')}
        </p>
      )}
    </>
  )
}
