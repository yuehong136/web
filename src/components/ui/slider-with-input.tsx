'use client'

import * as React from 'react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { FormTooltip } from './tooltip'

export interface SliderWithInputProps {
  /** 参数标签 */
  label: string
  /** 提示信息 */
  tooltip?: string
  /** 当前值 */
  value: number
  /** 值变更回调 */
  onChange: (value: number) => void
  /** 是否启用 */
  enabled?: boolean
  /** 启用状态变更回调 */
  onEnabledChange?: (enabled: boolean) => void
  /** 最小值 */
  min?: number
  /** 最大值 */
  max?: number
  /** 步长 */
  step?: number
  /** 是否禁用整个组件 */
  disabled?: boolean
  /** 自定义类名 */
  className?: string
  /** 是否显示开关（默认 true） */
  showSwitch?: boolean
  /** 是否只显示输入框（用于 max_tokens 等大范围值） */
  inputOnly?: boolean
  /** 输入框宽度 */
  inputWidth?: number
  /** 小数位数 */
  precision?: number
}

export const SliderWithInput: React.FC<SliderWithInputProps> = ({
  label,
  tooltip,
  value,
  onChange,
  enabled = true,
  onEnabledChange,
  min = 0,
  max = 1,
  step = 0.01,
  disabled = false,
  className,
  showSwitch = true,
  inputOnly = false,
  inputWidth = 70,
  precision = 2,
}) => {
  // A partially typed number (e.g. the minus sign in a penalty) is not
  // a new parameter value. Let the native input keep it until blur.
  const [draft, setDraft] = React.useState<string | null>(null)
  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { value: text, valueAsNumber: next } = event.currentTarget
    setDraft(text)
    if (Number.isFinite(next) && next >= min && next <= max && next !== value) {
      onChange(next)
    }
  }
  const commit = (event: React.FocusEvent<HTMLInputElement>) => {
    const next = event.currentTarget.valueAsNumber
    setDraft(null)
    if (!Number.isFinite(next)) return
    const bounded = Math.max(min, Math.min(max, next))
    if (bounded !== value) onChange(bounded)
  }

  const isActive = showSwitch ? enabled : true
  const displayPrecision = step < 1 ? precision : 0

  return (
    <div className={cn('space-y-space-sm', className)}>
      {/* 标签行 */}
      <div className="flex items-center gap-space-xs">
        <span className="text-sm font-medium text-fg">{label}</span>
        {tooltip && <FormTooltip tooltip={tooltip} />}
      </div>

      {/* 控件行：开关 + 滑块 + 输入框 */}
      <div className="flex items-center gap-space-base">
        {/* 开关 */}
        {showSwitch && (
          <Switch
            aria-label={label}
            checked={enabled}
            onCheckedChange={onEnabledChange}
            disabled={disabled}
          />
        )}

        {/* 滑块（仅在启用且非 inputOnly 模式时显示） */}
        {isActive && !inputOnly && (
          <Slider
            aria-label={label}
            value={[value]}
            onValueChange={([next]) => {
              setDraft(null)
              onChange(next)
            }}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            className="flex-1"
          />
        )}

        {/* 输入框（仅在启用时显示） */}
        {isActive && (
          <Input
            type="number"
            inputMode={step < 1 ? 'decimal' : 'numeric'}
            aria-label={label}
            value={
              draft ?? (inputOnly ? value : value.toFixed(displayPrecision))
            }
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.preventDefault()
                event.currentTarget.blur()
              }
            }}
            onChange={handleInputChange}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            inputSize="sm"
            style={{ width: inputWidth }}
            className={cn(
              'h-9 rounded-radius-md px-space-sm text-center text-sm',
              '[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none',
              disabled && 'cursor-not-allowed opacity-50',
            )}
          />
        )}
      </div>
    </div>
  )
}

export default SliderWithInput
