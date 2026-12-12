import * as React from 'react'
import { RadioGroup as Group } from '@base-ui/react/radio-group'
import { Radio } from '@base-ui/react/radio'
import { Circle } from 'lucide-react'
import { cn } from '@/lib/utils'

const RadioGroup = React.forwardRef<
  HTMLDivElement,
  Omit<React.ComponentPropsWithoutRef<'div'>, 'defaultValue'> & {
    value?: string
    defaultValue?: string
    name?: string
    required?: boolean
    disabled?: boolean
    onValueChange?: (value: string) => void
  }
>(({ className, onValueChange, ...props }, ref) => {
  return (
    <Group<string>
      onValueChange={(value) => onValueChange?.(value)}
      className={cn('grid gap-space-sm', className)}
      {...props}
      ref={ref}
    />
  )
})
RadioGroup.displayName = 'RadioGroup'

const RadioGroupItem = React.forwardRef<
  HTMLButtonElement,
  React.HTMLAttributes<HTMLElement> & { value: string; disabled?: boolean }
>(({ className, value, ...props }, ref) => {
  return (
    <Radio.Root
      nativeButton
      value={value}
      render={
        <button aria-label={props['aria-label']} type="button" value={value} />
      }
      ref={ref}
      className={cn(
        'aspect-square size-icon-sm shrink-0 rounded-radius-full border transition-colors duration-(--motion-fast) motion-reduce:transition-none',
        'border-line-strong bg-surface data-unchecked:hover:border-line-strong',
        'ring-offset-surface',
        'focus:outline-hidden focus-visible:ring-2 focus-visible:ring-line-focus focus-visible:ring-offset-2',
        'disabled:cursor-not-allowed disabled:opacity-50',
        'data-checked:border-accent-solid data-checked:bg-surface',
        className,
      )}
      {...props}
    >
      <Radio.Indicator className="flex items-center justify-center">
        <Circle className="size-2 fill-accent-solid text-accent-solid" />
      </Radio.Indicator>
    </Radio.Root>
  )
})
RadioGroupItem.displayName = 'RadioGroupItem'

export { RadioGroup, RadioGroupItem }
