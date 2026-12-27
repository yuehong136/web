import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { PreferenceChoiceGroup } from './preference-choice-group'

export interface TypeCard<T extends string> {
  value: T
  label: string
  /** One line: what this is for. */
  description: string
  icon: ReactNode
  /** An identity tint pair, e.g. `bg-avatar-7-bg text-avatar-7-fg`. */
  tone: string
}

/**
 * The question a create or import dialog starts with: what is it going to be.
 * Cards with native radio semantics; Enter submits the form around them.
 */
export function TypeCards<T extends string>({
  label,
  value,
  cards,
  onChange,
  className,
}: {
  label: string
  value: T
  cards: readonly TypeCard<T>[]
  onChange: (value: T) => void
  /** Columns; two from `sm` up unless said otherwise. */
  className?: string
}) {
  return (
    <PreferenceChoiceGroup
      label={label}
      value={value}
      onChange={onChange}
      labelClassName="font-medium"
      className={cn('max-sm:grid-cols-1', className)}
      choices={cards.map(({ icon, tone, ...card }) => ({
        ...card,
        icon: (
          <span
            aria-hidden="true"
            className={cn(
              'flex size-9 items-center justify-center rounded-radius-lg [&_svg]:size-icon-md',
              tone,
            )}
          >
            {icon}
          </span>
        ),
      }))}
    />
  )
}
