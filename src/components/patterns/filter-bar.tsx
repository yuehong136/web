import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useIsPhone } from '@/hooks/use-media-query'
import { cn } from '@/lib/utils'
import { FilterChip, type FilterDefinition } from './filter-chip'
import {
  FilterSortMenu,
  type FilterBarChoice,
  type FilterBarSort,
} from './filter-sort-menu'
import { ToolbarRow } from './toolbar-row'
import { ViewSwitch, type CollectionView } from './view-switch'

export type { FilterDefinition, FilterOption } from './filter-chip'
export type { FilterBarChoice } from './filter-sort-menu'

export interface FilterBarSearch {
  value: string
  onChange: (value: string) => void
  /** Lets a search that runs while typing wait for an input method. */
  onComposingChange?: (composing: boolean) => void
  placeholder: string
  /** Accessible name; defaults to the placeholder. */
  label?: string
}

export interface FilterBarProps {
  /** Goes before everything: a switch or picker that sets what is listed. */
  leading?: ReactNode
  search?: FilterBarSearch
  /** Filter chips, in display order. Their values are fully controlled. */
  filters?: FilterDefinition[]
  onFilterChange?: (key: string, value: string[]) => void
  /** Shown once any chip is set; clears search-independent filters. */
  onClearFilters?: () => void
  /** The one sort menu. Its trigger shows the current sort option. */
  sort?: FilterBarSort
  /** Extra display choices listed in the same menu (e.g. time format). */
  display?: FilterBarChoice[]
  view?: { value: CollectionView; onChange: (value: CollectionView) => void }
  /** Extra trailing controls. Prefer the slots above before adding here. */
  actions?: ReactNode
  className?: string
}

/** The search field of a collection. */
export function FilterSearch({
  value,
  onChange,
  onComposingChange,
  placeholder,
  label,
}: FilterBarSearch) {
  return (
    <Input
      type="search"
      inputSize="sm"
      aria-label={label ?? placeholder}
      placeholder={placeholder}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onCompositionStart={() => onComposingChange?.(true)}
      onCompositionEnd={() => onComposingChange?.(false)}
      leftIcon={<Search className="size-icon-sm" aria-hidden="true" />}
    />
  )
}

/**
 * The collection toolbar: search, filter chips, one sort menu and the
 * list/grid switch, always in that order. Presentational only — callers own
 * every value and decide whether filtering is server- or page-scoped.
 *
 * On phones it takes two rows at most: the search with sort and view beside
 * it, then the chips in one row that scrolls sideways.
 */
export function FilterBar({
  leading,
  search,
  filters = [],
  onFilterChange,
  onClearFilters,
  sort,
  display,
  view,
  actions,
  className,
}: FilterBarProps) {
  const { t } = useTranslation()
  const phone = useIsPhone()
  const anySet = filters.some((filter) => filter.value.length > 0)
  const field = search ? (
    <div className="min-w-0 flex-1 md:w-56 md:flex-none">
      <FilterSearch {...search} />
    </div>
  ) : null
  const chips = (
    <>
      {filters.map((filter) => (
        <FilterChip
          key={filter.key}
          filter={filter}
          onChange={(value) => onFilterChange?.(filter.key, value)}
        />
      ))}
      {anySet && onClearFilters ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-xs text-fg-muted"
          onClick={onClearFilters}
        >
          <X className="size-icon-xs" aria-hidden="true" />
          {t('common.patterns.filterBar.clearFilters')}
        </Button>
      ) : null}
    </>
  )
  const shown = (
    <>
      <FilterSortMenu sort={sort} display={display} />
      {view ? <ViewSwitch value={view.value} onChange={view.onChange} /> : null}
    </>
  )
  return (
    <div
      data-slot="filter-bar"
      className={cn(
        'flex min-w-0 flex-wrap items-center gap-space-sm',
        className,
      )}
    >
      {phone ? (
        <>
          {field}
          {field ? shown : null}
          <ToolbarRow>
            {leading}
            {chips}
            {actions}
            {field ? null : shown}
          </ToolbarRow>
        </>
      ) : (
        <>
          {leading}
          {field}
          {chips}
          <span className="min-w-0 flex-1" aria-hidden="true" />
          {actions}
          {shown}
        </>
      )}
    </div>
  )
}
