import * as React from 'react'
import { Slider as Range } from '@base-ui/react/slider'
import { cn } from '@/lib/utils'

type SliderProps = Omit<
  React.HTMLAttributes<HTMLDivElement>,
  'defaultValue' | 'onChange'
> & {
  value?: number[]
  defaultValue?: number[]
  min?: number
  max?: number
  step?: number
  disabled?: boolean
  name?: string
  onValueChange?: (value: number[]) => void
  onValueCommit?: (value: number[]) => void
}

const Slider = React.forwardRef<HTMLDivElement, SliderProps>(
  (
    {
      className,
      value,
      defaultValue,
      onValueChange,
      onValueCommit,
      onKeyDown,
      'aria-label': label,
      'aria-labelledby': labelledBy,
      'aria-describedby': describedBy,
      'aria-valuetext': valueText,
      ...props
    },
    ref,
  ) => (
    <Range.Root<number[]>
      ref={ref}
      className={cn(
        'relative flex w-full touch-none items-center select-none',
        className,
      )}
      largeStep={(props.step ?? 1) * 10}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (event.key === 'Enter') event.preventDefault()
      }}
      value={value}
      defaultValue={defaultValue ?? [props.min ?? 0]}
      onValueChange={(next) => onValueChange?.(next)}
      onValueCommitted={(next) => onValueCommit?.(next)}
      {...props}
    >
      <Range.Control className="relative flex h-5 w-full items-center data-disabled:opacity-50">
        <Range.Track className="relative h-2 w-full rounded-radius-full bg-fill-pressed">
          <Range.Indicator className="absolute h-full rounded-radius-full bg-accent-solid" />
          {(value ?? defaultValue ?? [0]).map((_, index) => (
            <Range.Thumb
              key={index}
              index={index}
              aria-label={label}
              aria-labelledby={labelledBy}
              aria-describedby={describedBy}
              aria-valuetext={valueText}
              className="size-5 rounded-radius-full border-2 border-accent-solid bg-knob focus-within:ring-2 focus-within:ring-line-focus focus-within:ring-offset-2 focus-within:ring-offset-surface"
            />
          ))}
        </Range.Track>
      </Range.Control>
    </Range.Root>
  ),
)
Slider.displayName = 'Slider'

type FormSliderProps = Omit<SliderProps, 'value'> & {
  onChange: (value: number) => void
  value: number
}

const FormSlider = React.forwardRef<HTMLDivElement, FormSliderProps>(
  ({ onChange, value, ...props }, ref) => (
    <Slider
      {...props}
      ref={ref}
      value={[value]}
      onValueChange={([next]) => onChange(next)}
    />
  ),
)
FormSlider.displayName = 'FormSlider'

export { FormSlider, Slider }
