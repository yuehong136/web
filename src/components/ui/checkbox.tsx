'use client'

import * as React from 'react'
import { Checkbox as CheckboxPrimitive } from '@base-ui/react/checkbox'
import { Check, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface CheckboxProps extends Omit<
  React.HTMLAttributes<HTMLElement>,
  'value' | 'onChange'
> {
  indeterminate?: boolean
  checked?: boolean | 'indeterminate'
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  value?: string
  name?: string
  form?: string
  disabled?: boolean
  required?: boolean
}

const Checkbox = React.forwardRef<HTMLButtonElement, CheckboxProps>(
  (
    {
      className,
      checked,
      indeterminate = checked === 'indeterminate',
      onCheckedChange,
      onKeyDown,
      ...props
    },
    ref,
  ) => (
    <CheckboxPrimitive.Root
      nativeButton
      render={<button type="button" aria-label={props['aria-label']} />}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        // Enter must never implicitly install or save from a checkbox.
        if (event.key === 'Enter') event.preventDefault()
      }}
      indeterminate={indeterminate}
      onCheckedChange={(value) => onCheckedChange?.(value)}
      ref={ref}
      className={cn(
        'peer size-icon-sm shrink-0 rounded-radius-sm border outline-0 transition-colors duration-(--motion-fast) motion-reduce:transition-none',
        'border-line-strong bg-surface',
        'data-unchecked:hover:border-line-strong',
        'focus-visible:ring-2 focus-visible:ring-line-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
        'disabled:cursor-not-allowed disabled:opacity-50',
        'data-checked:border-accent-solid data-checked:bg-accent-solid data-checked:text-accent-on-solid',
        'data-indeterminate:border-accent-solid data-indeterminate:bg-accent-solid data-indeterminate:text-accent-on-solid',
        className,
      )}
      checked={checked === 'indeterminate' ? false : checked}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        className={cn('flex items-center justify-center text-current')}
      >
        {indeterminate ? (
          <Minus className="size-3" />
        ) : (
          <Check className="size-3" />
        )}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  ),
)

Checkbox.displayName = 'Checkbox'

export { Checkbox }
