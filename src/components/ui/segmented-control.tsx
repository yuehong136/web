import * as React from 'react'
import { RadioGroup } from '@base-ui/react/radio-group'
import { Radio } from '@base-ui/react/radio'
import { cn } from '@/lib/utils'
import {
  segmentedIndicatorClass,
  segmentedItemVariants,
  segmentedListVariants,
} from './segmented-variants'
import { useSlidingIndicator } from './use-sliding-indicator'

export interface SegmentedControlOption<T extends string = string> {
  value: T
  /**
   * Visible text. With `iconOnly` it becomes the item's accessible name and
   * hover title, so pass a string there.
   */
  label: React.ReactNode
  icon?: React.ReactNode
  disabled?: boolean
}

export interface SegmentedControlProps<T extends string = string> extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  'onChange' | 'defaultValue' | 'dir'
> {
  value: T
  onValueChange: (value: T) => void
  options: readonly SegmentedControlOption<T>[]
  /** Show only icons; labels become each item's name and hover title. */
  iconOnly?: boolean
  size?: 'sm' | 'md'
  /** Stretch across the container with equal-width items, e.g. in forms. */
  fullWidth?: boolean
  /** Per-option sizing for constrained toolbars. Does not style the group. */
  itemClassName?: string
  disabled?: boolean
}

/**
 * One choice out of a few, always visible: view switches, scopes, modes and
 * short form choices. It is a radio group: Tab enters at the chosen
 * item, arrow keys move and choose, and the choice is exposed as a checked
 * radio, never by colour alone.
 * Name the group with `aria-label` or `aria-labelledby`; other attributes
 * (a form field's id and aria-describedby) land on the group.
 */
export function SegmentedControl<T extends string = string>({
  value,
  onValueChange,
  options,
  iconOnly = false,
  size = 'md',
  fullWidth = false,
  itemClassName,
  disabled = false,
  className,
  onKeyDown,
  onKeyDownCapture,
  ...props
}: SegmentedControlProps<T>) {
  const indicatorRef = useSlidingIndicator<HTMLSpanElement>(
    '[role="radio"][data-checked]',
  )
  return (
    <RadioGroup
      {...props}
      value={value}
      onValueChange={(next) => onValueChange(next as T)}
      disabled={disabled}
      aria-orientation="horizontal"
      onKeyDownCapture={(event) => {
        onKeyDownCapture?.(event)
        // A horizontal switch leaves vertical scrolling to its container.
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown')
          event.preventBaseUIHandler()
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (
          event.defaultPrevented ||
          event.key === 'ArrowUp' ||
          event.key === 'ArrowDown'
        ) {
          event.preventBaseUIHandler()
          return
        }
        if (event.key === 'Home' || event.key === 'End') {
          event.preventDefault()
          const choices =
            event.currentTarget.querySelectorAll<HTMLButtonElement>(
              'button[role="radio"]:enabled',
            )
          const target = choices[event.key === 'Home' ? 0 : choices.length - 1]
          target?.focus()
          target?.click()
        }
      }}
      className={cn(
        segmentedListVariants({ disabled }),
        fullWidth && 'flex w-full',
        className,
      )}
    >
      {options.map((option) => {
        const name =
          iconOnly && typeof option.label === 'string'
            ? option.label
            : undefined
        return (
          <Radio.Root
            nativeButton
            render={
              <button type="button" value={option.value} aria-label={name} />
            }
            key={option.value}
            value={option.value}
            disabled={option.disabled}
            aria-label={name}
            title={name}
            className={cn(
              segmentedItemVariants({ size, iconOnly }),
              fullWidth && 'flex-1 shrink',
              itemClassName,
            )}
          >
            {option.icon ? (
              <span aria-hidden="true" className="inline-flex">
                {option.icon}
              </span>
            ) : null}
            {iconOnly ? null : <span className="truncate">{option.label}</span>}
          </Radio.Root>
        )
      })}
      <span
        ref={indicatorRef}
        data-slot="sliding-indicator"
        hidden
        aria-hidden="true"
        className={segmentedIndicatorClass}
      />
    </RadioGroup>
  )
}
