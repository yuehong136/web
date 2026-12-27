import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown } from 'lucide-react'
import {
  ActionMenu,
  ActionMenuCheckboxItem,
  ActionMenuContent,
  ActionMenuItem,
  ActionMenuLabel,
  ActionMenuRadioGroup,
  ActionMenuRadioItem,
  ActionMenuSeparator,
  ActionMenuTrigger,
} from '@/components/ui/action-menu'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface FilterOption {
  value: string
  label: string
  /** How many items have it, shown after the label. */
  count?: number
}

export interface FilterDefinition {
  key: string
  label: string
  options: FilterOption[]
  /** Selected values; an empty array means the filter is not set. */
  value: string[]
  /** `single` replaces the value and closes the menu; `multiple` toggles. */
  selection?: 'single' | 'multiple'
}

export interface FilterChipProps {
  filter: FilterDefinition
  onChange: (value: string[]) => void
  /** `count` is for a bar that lists the chosen values elsewhere. */
  summary?: 'value' | 'count'
}

const OptionLabel = ({ option: { label, count } }: { option: FilterOption }) =>
  count === undefined ? (
    label
  ) : (
    <>
      <span className="min-w-0 truncate">{label}</span>
      <span className="ml-auto pl-space-md text-xs text-fg-subtle tabular-nums">
        {count}
      </span>
    </>
  )

/**
 * A dashed chip while unset, a filled "Label value" chip once set. The menu
 * keeps multi-select open between toggles and ends with a clear action.
 */
export function FilterChip({
  filter,
  onChange,
  summary: summaryKind = 'value',
}: FilterChipProps) {
  const { t } = useTranslation()
  const selected = filter.options.filter((option) =>
    filter.value.includes(option.value),
  )
  const set = selected.length > 0
  const summary = set
    ? summaryKind === 'count'
      ? selected.length
      : selected.length === 1
        ? selected[0].label
        : t('common.patterns.filterBar.moreValues', {
            value: selected[0].label,
            count: selected.length - 1,
          })
    : null
  const toggle = (value: string) =>
    onChange(
      filter.value.includes(value)
        ? filter.value.filter((item) => item !== value)
        : [...filter.value, value],
    )
  let items: ReactNode
  if (filter.selection === 'single') {
    items = (
      <ActionMenuRadioGroup
        value={filter.value[0] ?? ''}
        onValueChange={(value) => onChange(value ? [value] : [])}
      >
        {filter.options.map((option) => (
          <ActionMenuRadioItem key={option.value} value={option.value}>
            <OptionLabel option={option} />
          </ActionMenuRadioItem>
        ))}
      </ActionMenuRadioGroup>
    )
  } else {
    items = filter.options.map((option) => (
      <ActionMenuCheckboxItem
        key={option.value}
        checked={filter.value.includes(option.value)}
        onCheckedChange={() => toggle(option.value)}
      >
        <OptionLabel option={option} />
      </ActionMenuCheckboxItem>
    ))
  }
  return (
    <ActionMenu>
      <ActionMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          data-filter-key={filter.key}
          data-filter-set={set || undefined}
          className={cn(
            'border border-dashed border-line-strong text-xs font-normal text-fg-muted',
            set && 'border-solid border-line bg-sunken text-fg',
          )}
        >
          <span className={cn(set && 'text-fg-subtle')}>{filter.label}</span>
          {summary ? (
            <span className="max-w-40 truncate">{summary}</span>
          ) : null}
          <ChevronDown className="size-icon-xs" aria-hidden="true" />
        </Button>
      </ActionMenuTrigger>
      <ActionMenuContent align="start" className="min-w-44">
        <ActionMenuLabel className="px-space-sm py-space-xs text-xs text-fg-subtle">
          {filter.label}
        </ActionMenuLabel>
        {items}
        {set ? (
          <>
            <ActionMenuSeparator />
            <ActionMenuItem onSelect={() => onChange([])}>
              {t('common.patterns.filterBar.clearFilter')}
            </ActionMenuItem>
          </>
        ) : null}
      </ActionMenuContent>
    </ActionMenu>
  )
}
