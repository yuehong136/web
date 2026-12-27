import { useId, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import './preference-choice-group.css'

export interface PreferenceChoice<T extends string> {
  value: T
  label: string
  description?: string
  icon?: ReactNode
  preview?: ReactNode
}

/** Native radios keep arrow-key navigation and selection semantics together. */
export function PreferenceChoiceGroup<T extends string>({
  label,
  description,
  value,
  choices,
  variant = 'card',
  onChange,
  className,
  labelClassName,
}: {
  label: string
  description?: string
  value: T
  choices: readonly PreferenceChoice<T>[]
  variant?: 'card' | 'swatch'
  onChange: (value: T) => void
  className?: string
  /** For a question among form fields, whose labels are lighter. */
  labelClassName?: string
}) {
  const name = useId()
  const compact = variant === 'swatch'
  return (
    <fieldset className="min-w-0 space-y-space-base">
      <legend className={cn('text-sm font-semibold text-fg', labelClassName)}>
        {label}
      </legend>
      {description && <p className="text-sm text-fg-muted">{description}</p>}
      <div className={cn('grid grid-cols-2 gap-space-sm', className)}>
        {choices.map((choice) => (
          <label
            key={choice.value}
            htmlFor={`${name}-${choice.value}`}
            // Anchors the visually hidden radio inside its card. Otherwise it
            // is placed against an ancestor outside the scrolling settings
            // area, and focusing it scrolls the app shell out of view.
            className="relative min-w-0 cursor-pointer"
          >
            <input
              id={`${name}-${choice.value}`}
              className="peer sr-only"
              type="radio"
              aria-labelledby={`${name}-label-${choice.value}`}
              aria-describedby={
                choice.description
                  ? `${name}-description-${choice.value}`
                  : undefined
              }
              name={name}
              value={choice.value}
              checked={value === choice.value}
              onChange={() => onChange(choice.value)}
            />
            <span className="preference-choice flex h-full min-w-0 flex-col overflow-hidden rounded-radius-lg border text-fg transition-colors">
              {choice.preview && (
                <span aria-hidden="true">{choice.preview}</span>
              )}
              <span
                className={cn(
                  'flex min-w-0',
                  compact
                    ? 'items-center gap-space-2xs p-space-sm'
                    : 'items-start gap-space-sm p-space-base',
                )}
              >
                {choice.icon && <span className="shrink-0">{choice.icon}</span>}
                <span className="min-w-0 flex-1">
                  <span
                    id={`${name}-label-${choice.value}`}
                    className={cn(
                      'block font-medium wrap-anywhere',
                      compact ? 'text-xs @md:text-sm' : 'text-sm',
                    )}
                  >
                    {choice.label}
                  </span>
                  {choice.description && (
                    <span
                      id={`${name}-description-${choice.value}`}
                      className={
                        compact
                          ? 'sr-only'
                          : 'mt-space-xs block text-xs leading-relaxed text-fg-muted'
                      }
                    >
                      {choice.description}
                    </span>
                  )}
                </span>
                <Check
                  aria-hidden="true"
                  className={cn(
                    'size-icon-sm shrink-0 text-accent-fg',
                    value !== choice.value &&
                      (compact ? 'hidden' : 'invisible'),
                  )}
                />
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
