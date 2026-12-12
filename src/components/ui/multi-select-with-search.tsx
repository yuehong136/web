import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import {
  MultiValueTrigger,
  type PickerControlProps,
} from './multi-value-trigger'
import { Popover, PopoverContent } from './popover'
import { SearchOptions } from './search-options'
import {
  buildOptionSearchKeywords,
  getSelectOptions,
  type SelectOptionGroup,
} from './select-with-search.utils'

export type {
  SelectOption,
  SelectOptionGroup,
} from './select-with-search.utils'

export interface MultiSelectWithSearchProps extends PickerControlProps {
  options?: SelectOptionGroup[]
  value?: string[]
  onChange?(value: string[]): void
  triggerClassName?: string
  allowClear?: boolean
  placeholder?: string
  searchPlaceholder?: string
  emptyText?: string
  maxDisplayItems?: number
}

export function MultiSelectWithSearch({
  value = [],
  onChange,
  options = [],
  triggerClassName,
  className,
  allowClear = false,
  disabled,
  placeholder,
  searchPlaceholder,
  emptyText,
  maxDisplayItems = 3,
  ...control
}: MultiSelectWithSearchProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  if (disabled && open) setOpen(false)
  const toggle = (id: string) => {
    onChange?.(
      value.includes(id) ? value.filter((v) => v !== id) : [...value, id],
    )
  }
  const labels = new Map(
    options.flatMap(getSelectOptions).map((item) => [item.value, item.label]),
  )
  const caption = placeholder ?? t('common.selectPlaceholder')

  return (
    <Popover open={open && !disabled} onOpenChange={setOpen}>
      <MultiValueTrigger
        {...control}
        disabled={disabled}
        selections={value.map((id) => ({
          value: id,
          label: buildOptionSearchKeywords(labels.get(id))[0] ?? id,
          content: <span className="truncate">{labels.get(id) ?? id}</span>,
        }))}
        maxDisplayItems={maxDisplayItems}
        className={cn(className, triggerClassName)}
        placeholder={caption}
        onRemove={toggle}
        onClear={allowClear ? () => onChange?.([]) : undefined}
      />
      <PopoverContent
        aria-label={control['aria-label'] ?? caption}
        className="flex w-[max(var(--anchor-width),16rem)] flex-col overflow-hidden p-0"
        align="start"
      >
        <SearchOptions
          options={options}
          selection={value}
          onSelect={toggle}
          placeholder={searchPlaceholder ?? t('common.searchPlaceholder')}
          emptyText={emptyText ?? t('common.noResults')}
        />
      </PopoverContent>
    </Popover>
  )
}
