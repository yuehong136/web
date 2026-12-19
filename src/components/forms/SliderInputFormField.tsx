'use client'

import * as React from 'react'
import { useFormContext } from 'react-hook-form'
import { cn } from '@/lib/utils'
import { Slider } from '@/components/ui/slider'
import {
  documentOverlapFraction,
  useDocumentParserFields,
} from './parser-field-scope'
import {
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from '@/components/ui/form'

export type FormLayoutType = 'horizontal' | 'vertical'

interface SliderInputFormFieldProps {
  name: string
  label: string
  tooltip?: React.ReactNode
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

export function SliderInputFormField({
  name,
  label,
  tooltip,
  min = 0,
  max = 100,
  step = 1,
  defaultValue = 0,
  layout = 'horizontal',
  className,
  disabled = false,
  percentage = false,
}: SliderInputFormFieldProps) {
  const form = useFormContext()
  const labelId = React.useId()
  const documentScope = useDocumentParserFields()
  const dualOverlap =
    documentScope && name === 'parser_config.overlapped_percent'
  if (documentScope && name === 'parser_config.chunk_token_num')
    max = Math.min(max, 8192)
  if (documentScope && name === 'parser_config.auto_keywords') max = 32
  if (dualOverlap) max = 0.9
  const isHorizontal = layout === 'horizontal'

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

  return (
    <FormField
      control={form.control}
      name={name}
      defaultValue={defaultValue}
      render={({ field }) => {
        const storedValue = normalizeNumber(field.value)
        const rawValue = dualOverlap
          ? documentOverlapFraction(storedValue)
          : storedValue
        // 显示值：百分比模式下乘以100
        const displayValue = percentage
          ? Math.round(rawValue * multiplier)
          : rawValue

        const handleSliderChange = (values: number[]) => {
          const [next] = values
          field.onChange(
            percentage ? Math.round(next * multiplier) / multiplier : next,
          )
        }

        const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
          const inputValue = e.target.value
          if (inputValue === '') {
            field.onChange(min)
            return
          }
          const numValue = parseFloat(inputValue)
          if (!isNaN(numValue)) {
            // 百分比模式下，输入值除以100存储
            const actualValue = percentage
              ? Math.round(numValue) / multiplier
              : numValue
            const clampedValue = Math.min(Math.max(actualValue, min), max)
            field.onChange(clampedValue)
          }
        }

        // 百分比模式下的显示范围
        const displayMin = percentage ? min * multiplier : min
        const displayMax = percentage ? max * multiplier : max
        const displayStep = percentage
          ? Math.round(step * multiplier) || 1
          : step

        return (
          <FormItem
            className={cn(
              isHorizontal && 'flex items-start gap-3 space-y-0',
              className,
            )}
          >
            <FormLabel
              id={labelId}
              tooltip={tooltip}
              className={cn(
                'pt-1.5 text-sm text-fg-muted',
                isHorizontal && 'w-[140px] shrink-0',
              )}
            >
              {label}
            </FormLabel>
            <div
              className={cn(
                'flex items-center gap-4',
                isHorizontal ? 'min-w-0 flex-1' : 'w-full',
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
                    ref={field.ref}
                    onBlur={field.onBlur}
                    type="number"
                    aria-labelledby={
                      percentage ? `${labelId} ${labelId}-unit` : undefined
                    }
                    value={displayValue}
                    onChange={handleInputChange}
                    min={displayMin}
                    max={displayMax}
                    step={displayStep}
                    disabled={disabled}
                    className={cn(
                      'min-h-[var(--control-height-sm)] w-16 rounded-radius-md border border-line bg-surface px-space-xs text-center text-sm text-fg',
                      'focus:border-line-focus focus:ring-1 focus:ring-line-focus focus:outline-hidden',
                      '[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none',
                      disabled && 'cursor-not-allowed opacity-50',
                    )}
                  />
                </FormControl>
                {percentage && (
                  <span
                    id={`${labelId}-unit`}
                    className="ml-1 text-sm text-fg-muted"
                  >
                    %
                  </span>
                )}
              </div>
            </div>
            <FormMessage />
          </FormItem>
        )
      }}
    />
  )
}

export default SliderInputFormField
