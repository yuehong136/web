import { ChevronDown, X } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { PickerTrigger, type PickerControlProps } from './multi-value-trigger'
import { Popover, PopoverContent } from './popover'
import { SearchOptions } from './search-options'
import {
  getSelectOptions,
  type SelectOption,
  type SelectOptionGroup,
} from './select-with-search.utils'

export type {
  SelectOption,
  SelectOptionGroup,
} from './select-with-search.utils'

export interface SelectWithSearchProps extends PickerControlProps {
  options?: SelectOptionGroup[]
  value?: string
  onChange?(value: string): void
  triggerClassName?: string
  allowClear?: boolean
  placeholder?: string
  /** Keep a saved value readable while its catalogue is unavailable. */
  fallbackLabel?: ReactNode
  emptyText?: string
  searchPlaceholder?: string
  ariaLabel?: string
  variant?: 'default' | 'compact' | 'minimal'
  /** Use the smaller inline button when this control belongs to a composer. */
  inputGroup?: boolean
  renderIndicator?: (selected?: SelectOption) => ReactNode
  side?: 'top' | 'bottom'
}

export function SelectWithSearch({
  value = '',
  onChange,
  options = [],
  triggerClassName,
  className,
  allowClear = false,
  disabled = false,
  placeholder,
  fallbackLabel,
  emptyText,
  searchPlaceholder,
  ariaLabel,
  variant = 'default',
  inputGroup,
  renderIndicator,
  side = 'bottom',
  id,
  ...control
}: SelectWithSearchProps) {
  const { t } = useTranslation()
  const fallbackId = useId()
  const triggerId = id ?? fallbackId
  const labelId = inputGroup ? `${triggerId}-value` : undefined
  const [open, setOpen] = useState(false)
  if (disabled && open) setOpen(false)
  const entries = options.flatMap(getSelectOptions)
  const selected = entries.find((option) => option.value === value)
  const rich = entries.some((item) => item.icon || item.description)
  const select = (next: string) => {
    setOpen(false)
    onChange?.(next)
  }

  return (
    <Popover open={open && !disabled} onOpenChange={setOpen}>
      <div
        className={cn(
          'relative min-w-0',
          variant !== 'default' && 'inline-flex max-w-full',
        )}
      >
        <PickerTrigger
          {...control}
          inputGroup={inputGroup}
          id={triggerId}
          aria-label={ariaLabel ?? control['aria-label']}
          aria-describedby={
            [labelId, control['aria-describedby']].filter(Boolean).join(' ') ||
            undefined
          }
          disabled={disabled}
          className={cn(
            'h-[var(--control-height)] w-full justify-between font-normal aria-expanded:border-line-focus',
            variant !== 'default' && 'w-auto max-w-full',
            variant === 'minimal' && 'border-transparent shadow-none',
            className,
            triggerClassName,
            value && allowClear && 'pr-14',
          )}
        >
          {selected?.icon && (
            <span
              aria-hidden
              className="flex size-6 shrink-0 items-center justify-center"
            >
              {selected.icon}
            </span>
          )}
          {selected ? (
            <span id={labelId} className="min-w-0 flex-1 truncate text-left">
              {selected.label}
            </span>
          ) : (
            <span
              id={labelId}
              className="min-w-0 flex-1 truncate text-left text-fg-subtle"
            >
              {(value && fallbackLabel) ||
                placeholder ||
                t('common.selectPlaceholder')}
            </span>
          )}
          {renderIndicator?.(selected) ?? (
            <ChevronDown
              className="ml-auto size-icon-sm text-fg-subtle"
              aria-hidden
            />
          )}
        </PickerTrigger>
        {value && allowClear && (
          <button
            type="button"
            disabled={disabled}
            aria-label={
              ariaLabel
                ? t('common.modelPicker.clear', { name: ariaLabel })
                : t('common.clear')
            }
            onClick={() => {
              document.getElementById(triggerId)?.focus()
              select('')
            }}
            className="absolute top-1/2 right-7 flex size-6 -translate-y-1/2 items-center justify-center rounded-radius-sm text-fg-subtle focus-ring hover:bg-fill-pressed hover:text-fg"
          >
            <X aria-hidden className="size-3.5" />
          </button>
        )}
      </div>
      <PopoverContent
        aria-label={
          ariaLabel ??
          control['aria-label'] ??
          placeholder ??
          t('common.selectPlaceholder')
        }
        className={cn(
          'flex w-[max(var(--anchor-width),14rem)] flex-col overflow-hidden p-0',
          rich && 'w-[max(var(--anchor-width),22rem)]',
        )}
        align="start"
        side={side}
        sideOffset={6}
        onInputCapture={(event) => {
          // Filtering an upward-opening picker can flip it below the composer
          // mid-keystroke. Keep its initial height for this opening only.
          // The popup's max-height still tracks the available viewport.
          const popup = event.currentTarget
          if (inputGroup && popup.dataset.side === 'top' && !popup.style.height)
            popup.style.height = `${popup.offsetHeight}px`
        }}
      >
        <SearchOptions
          options={options}
          selection={value}
          onSelect={select}
          emptyText={emptyText ?? t('common.noResults')}
          placeholder={searchPlaceholder ?? t('common.searchPlaceholder')}
        />
      </PopoverContent>
    </Popover>
  )
}
