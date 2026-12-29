'use client'

import * as React from 'react'
import { useFormContext, type ControllerRenderProps } from 'react-hook-form'
import { cn } from '@/lib/utils'
import { Slider } from '@/components/ui/slider'
import {
  documentOverlapFraction,
  useDocumentParserFields,
} from './parser-field-scope'
import { stackedLabelClass } from './stacked-field'
import {
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from '@/components/ui/form'

/** `stacked` is a field of a settings column, with its help below. */
export type FormLayoutType = 'horizontal' | 'vertical' | 'stacked' | 'compact'

interface SliderInputFormFieldProps {
  name: string
  label: string
  tooltip?: React.ReactNode
  /** Shown under the control. */
  help?: React.ReactNode
  min?: number
  max?: number
  step?: number
  defaultValue?: number
  layout?: FormLayoutType
  className?: string
  disabled?: boolean
  /** 是否显示为百分比（值 0-1 显示为 0%-100%） */
  percentage?: boolean
}

/** Pixels the pointer travels on the label for one step. */
const SCRUB_DISTANCE = 2

/** A whole step is the smallest one; a decimal step can be divided. */
const smallStep = (step: number) => (Number.isInteger(step) ? step : step / 10)

function withoutFloatNoise(value: number) {
  return Number(value.toFixed(6))
}

export function SliderInputFormField(props: SliderInputFormFieldProps) {
  const form = useFormContext()
  return (
    <FormField
      control={form.control}
      name={props.name}
      defaultValue={props.defaultValue ?? 0}
      render={({ field }) => <SliderInputControl {...props} field={field} />}
    />
  )
}

/**
 * One number, three ways to set it: the slider, the field, and dragging the
 * label sideways. Arrow keys in the field and the drag move by one step, ten
 * with Shift and a tenth with Alt.
 */
function SliderInputControl({
  name,
  label,
  tooltip,
  help,
  min = 0,
  max = 100,
  step = 1,
  defaultValue = 0,
  layout = 'horizontal',
  className,
  disabled = false,
  percentage = false,
  field: { value: fieldValue, onChange, onBlur, ref },
}: SliderInputFormFieldProps & { field: ControllerRenderProps }) {
  const labelId = React.useId()
  const documentScope = useDocumentParserFields()
  const dualOverlap =
    documentScope && name === 'parser_config.overlapped_percent'
  if (documentScope && name === 'parser_config.chunk_token_num')
    max = Math.min(max, 8192)
  if (documentScope && name === 'parser_config.auto_keywords') max = 32
  if (dualOverlap) max = 0.9
  const isHorizontal = layout === 'horizontal'
  const compact = layout === 'compact'
  const isStacked = layout === 'stacked' || compact

  // 百分比模式下的转换系数
  const multiplier = percentage ? 100 : 1

  const normalizeNumber = (value: unknown) => {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value
    }

    if (typeof value === 'string') {
      const parsed = Number.parseFloat(value)
      if (Number.isFinite(parsed)) {
        return parsed
      }
    }

    return defaultValue
  }

  const storedValue = normalizeNumber(fieldValue)
  const rawValue = dualOverlap
    ? documentOverlapFraction(storedValue)
    : storedValue
  // 显示值：百分比模式下乘以100
  const displayValue = percentage ? Math.round(rawValue * multiplier) : rawValue

  // 百分比模式下的显示范围
  const displayMin = percentage ? min * multiplier : min
  const displayMax = percentage ? max * multiplier : max
  const displayStep = percentage ? Math.round(step * multiplier) || 1 : step

  // What is being typed is not a value yet: "2" on the way to "2048", or an
  // empty field. It reaches the form once it is one, and is settled on leaving.
  const [draft, setDraft] = React.useState<{
    text: string
    before: unknown
  } | null>(null)

  const store = (value: number) => {
    if (value !== rawValue) onChange(value)
  }
  const settle = (value: number) =>
    Math.min(
      Math.max(Number.isInteger(step) ? Math.round(value) : value, min),
      max,
    )
  // 百分比模式下，输入值除以100存储
  const fromDisplay = (value: number) =>
    percentage ? Math.round(value) / multiplier : value

  const handleSliderChange = ([next]: number[]) => {
    setDraft(null)
    onChange(percentage ? Math.round(next * multiplier) / multiplier : next)
  }

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const text = event.target.value
    setDraft({ text, before: draft ? draft.before : fieldValue })
    const typed = fromDisplay(Number.parseFloat(text))
    if (typed === settle(typed)) store(typed)
  }

  const commitDraft = () => {
    if (!draft) return
    setDraft(null)
    const typed = Number.parseFloat(draft.text)
    if (Number.isFinite(typed)) store(settle(fromDisplay(typed)))
    // Clearing passes through shorter numbers, which may have been stored.
    else if (draft.before !== fieldValue) onChange(draft.before)
  }

  const stepFor = (event: { shiftKey: boolean; altKey: boolean }) =>
    event.shiftKey
      ? displayStep * 10
      : event.altKey
        ? smallStep(displayStep)
        : displayStep

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      commitDraft()
    }
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    const typed = draft ? Number.parseFloat(draft.text) : displayValue
    const from = Number.isFinite(typed) ? typed : displayValue
    const change = event.key === 'ArrowUp' ? stepFor(event) : -stepFor(event)
    setDraft(null)
    store(settle(fromDisplay(withoutFloatNoise(from + change))))
  }

  // The label takes the drag; a press without one still focuses the field.
  const scrub = React.useRef<{ x: number; value: number } | null>(null)
  const scrubbed = React.useRef(false)
  const scrubHandlers: React.HTMLAttributes<HTMLLabelElement> = {
    onPointerDown: (event) => {
      scrubbed.current = false
      if (event.button !== 0) return
      scrub.current = { x: event.clientX, value: displayValue }
      // Captured from the start, or a release outside the label would go
      // unseen and leave the value following the bare pointer. By the text
      // under the pointer, so that its cursor lasts for the whole drag.
      if (event.target instanceof Element)
        event.target.setPointerCapture?.(event.pointerId)
    },
    onPointerMove: (event) => {
      const start = scrub.current
      if (!start) return
      const steps = (event.clientX - start.x) / SCRUB_DISTANCE
      if (!scrubbed.current) {
        if (Math.abs(steps) < 2) return
        scrubbed.current = true
        setDraft(null)
      }
      start.x = event.clientX
      start.value = Math.min(
        Math.max(start.value + steps * stepFor(event), displayMin),
        displayMax,
      )
      const unit = event.altKey ? smallStep(displayStep) : displayStep
      const snapped = Math.round(start.value / unit) * unit
      store(settle(fromDisplay(withoutFloatNoise(snapped))))
    },
    onPointerUp: () => (scrub.current = null),
    onPointerCancel: () => (scrub.current = null),
    onClick: (event) => {
      if (scrubbed.current) event.preventDefault()
    },
  }

  return (
    <FormItem
      className={cn(
        isHorizontal && 'flex items-start gap-3 space-y-0',
        compact &&
          'flex min-w-0 flex-wrap items-center space-y-0 gap-x-space-base gap-y-space-xs',
        layout === 'stacked' && 'space-y-space-xs',
        className,
      )}
    >
      <FormLabel
        id={labelId}
        tooltip={tooltip}
        className={
          isStacked
            ? cn(
                stackedLabelClass,
                compact && 'min-w-0 flex-[1_1_12rem] wrap-anywhere',
              )
            : cn(
                'pt-1.5 text-sm text-fg-muted',
                isHorizontal && 'w-[140px] shrink-0',
              )
        }
        {...(disabled ? undefined : scrubHandlers)}
      >
        <span
          className={cn(
            !disabled &&
              'cursor-ew-resize [touch-action:pan-y] transition-colors duration-(--motion-fast) select-none hover:text-fg',
          )}
        >
          {label}
        </span>
      </FormLabel>
      <div
        className={cn(
          'flex items-center gap-4',
          compact
            ? 'min-w-0 flex-[2_1_14rem]'
            : isHorizontal
              ? 'min-w-0 flex-1'
              : 'w-full',
        )}
      >
        <Slider
          aria-labelledby={labelId}
          aria-valuetext={percentage ? `${displayValue}%` : undefined}
          value={[rawValue]}
          onValueChange={handleSliderChange}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          className="flex-1"
        />
        <div className="flex shrink-0 items-center">
          <FormControl>
            <input
              ref={ref}
              onBlur={() => {
                commitDraft()
                onBlur()
              }}
              onKeyDown={handleKeyDown}
              type="number"
              inputMode={Number.isInteger(displayStep) ? 'numeric' : 'decimal'}
              aria-labelledby={
                percentage ? `${labelId} ${labelId}-unit` : undefined
              }
              value={draft?.text ?? displayValue}
              onChange={handleInputChange}
              min={displayMin}
              max={displayMax}
              step={displayStep}
              disabled={disabled}
              className={cn(
                'min-h-[var(--control-height-sm)] w-16 rounded-radius-md border border-line bg-surface px-space-xs text-center text-sm text-fg tabular-nums',
                'focus:border-line-focus focus:ring-1 focus:ring-line-focus focus:outline-hidden',
                '[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none',
                disabled && 'cursor-not-allowed opacity-50',
              )}
            />
          </FormControl>
          {percentage && (
            <span id={`${labelId}-unit`} className="ml-1 text-sm text-fg-muted">
              %
            </span>
          )}
        </div>
      </div>
      {compact && help ? (
        <div className="min-w-0 basis-full">{help}</div>
      ) : (
        help
      )}
      <FormMessage className={compact ? 'basis-full' : undefined} />
    </FormItem>
  )
}

export default SliderInputFormField
