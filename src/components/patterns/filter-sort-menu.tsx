import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowUpDown } from 'lucide-react'
import {
  ActionMenu,
  ActionMenuContent,
  ActionMenuLabel,
  ActionMenuRadioGroup,
  ActionMenuRadioItem,
  ActionMenuSeparator,
  ActionMenuTrigger,
} from '@/components/ui/action-menu'
import { Button } from '@/components/ui/button'
import type { FilterOption } from './filter-chip'

/** One single-choice group inside the sort menu. */
export interface FilterBarChoice {
  key: string
  label: string
  value: string
  options: FilterOption[]
  onChange: (value: string) => void
}

/** The sort order, whose trigger shows the current one. */
export type FilterBarSort = Omit<FilterBarChoice, 'key' | 'label'> & {
  label?: string
}

/** The one sort menu of a collection, with display choices below the order. */
export function FilterSortMenu({
  sort,
  display = [],
}: {
  sort?: FilterBarSort
  display?: FilterBarChoice[]
}) {
  const { t } = useTranslation()
  const sortTitle = sort?.label ?? t('common.patterns.filterBar.sort')
  const sortLabel = sort?.options.find(
    (option) => option.value === sort.value,
  )?.label
  const menuGroups: FilterBarChoice[] = [
    ...(sort ? [{ ...sort, key: 'sort', label: sortTitle }] : []),
    ...display,
  ]
  if (!menuGroups.length) return null
  return (
    <ActionMenu>
      <ActionMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          data-slot="filter-bar-sort"
          aria-label={sortLabel ? `${sortTitle}: ${sortLabel}` : sortTitle}
          className="text-xs font-normal text-fg-muted"
        >
          <ArrowUpDown className="size-icon-sm" aria-hidden="true" />
          <span className="max-md:sr-only">{sortLabel ?? sortTitle}</span>
        </Button>
      </ActionMenuTrigger>
      <ActionMenuContent align="end" className="min-w-52">
        {menuGroups.map((group, index) => (
          <Fragment key={group.key}>
            {index > 0 ? <ActionMenuSeparator /> : null}
            <ActionMenuLabel className="px-space-sm py-space-xs text-xs text-fg-subtle">
              {group.label}
            </ActionMenuLabel>
            <ActionMenuRadioGroup
              value={group.value}
              onValueChange={group.onChange}
            >
              {group.options.map((option) => (
                <ActionMenuRadioItem key={option.value} value={option.value}>
                  {option.label}
                </ActionMenuRadioItem>
              ))}
            </ActionMenuRadioGroup>
          </Fragment>
        ))}
      </ActionMenuContent>
    </ActionMenu>
  )
}
