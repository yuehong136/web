import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ListFilter, X } from 'lucide-react'
import { focusFirst } from '@/components/ui/dialog-focus'
import { Button } from '@/components/ui/button'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { HeldContent } from '@/components/ui/leaving-content'
import { prefersLessData, whenIdle } from '@/lib/idle'
import { FilterSearch, type FilterBarSearch } from './filter-bar'
import { FilterChip, type FilterDefinition } from './filter-chip'
import type { FilterSheetProps } from './filter-sheet'
import {
  FilterSortMenu,
  type FilterBarChoice,
  type FilterBarSort,
} from './filter-sort-menu'
import { ViewSwitch, type CollectionView } from './view-switch'
import './filter-toolbar.css'

const FilterSheet = lazyPanel<FilterSheetProps>(
  async () => ({ default: (await import('./filter-sheet')).FilterSheet }),
  <></>,
)
const warmSheet = () => {
  if (!prefersLessData()) void FilterSheet.preload()
}

export interface FilterToolbarProps {
  search: FilterBarSearch
  /** Fully controlled; a filter without choices is left out. */
  filters: FilterDefinition[]
  onFilterChange: (key: string, value: string[]) => void
  /** Clears every filter, but not the search text. */
  onClearFilters: () => void
  sort?: FilterBarSort
  display?: FilterBarChoice[]
  view?: { value: CollectionView; onChange: (value: CollectionView) => void }
  /** What the sheet's closing button says, e.g. "Show 12 agents". */
  resultLabel?: string
}

/**
 * One row of controls over a collection, with what is chosen listed below it
 * as removable chips. On phones the search stays, and everything else moves
 * into a sheet behind one button.
 */
export function FilterToolbar({
  search,
  filters,
  onFilterChange,
  onClearFilters,
  sort,
  display,
  view,
  resultLabel,
}: FilterToolbarProps) {
  const { t } = useTranslation()
  const root = useRef<HTMLDivElement>(null)
  const [sheet, setSheet] = useState<'open' | 'closed'>()
  const shown = filters.filter((filter) => filter.options.length > 0)
  const chosen = shown.flatMap((filter) =>
    filter.value.map((value) => ({
      filter,
      value,
      label:
        filter.options.find((option) => option.value === value)?.label ?? value,
    })),
  )
  const count = chosen.length

  useEffect(() => {
    if (!window.matchMedia?.('(width < 48rem)').matches) return
    return whenIdle(warmSheet)
  }, [])

  // A chip that is removed takes the focus with it: hand it to the next one,
  // or to the control the value came from.
  const removed = useRef<{ index: number; key: string }>(undefined)
  useLayoutEffect(() => {
    const { current } = removed
    if (!current || !root.current) return
    removed.current = undefined
    const find = (selector: string) => [
      ...root.current!.querySelectorAll<HTMLElement>(selector),
    ]
    const chips = count ? find('[data-slot="filter-value"]') : []
    focusFirst([
      ...chips.slice(Math.min(current.index, count - 1)),
      ...find(`[data-filter-key="${current.key}"]`),
      ...find('[data-slot="filter-toolbar-more"]'),
    ])
  }, [count])

  return (
    <div
      ref={root}
      data-slot="filter-toolbar"
      className="flex min-w-0 flex-col"
    >
      <div className="flex min-w-0 items-center gap-space-sm">
        <div className="min-w-0 flex-1 md:w-56 md:flex-none">
          <FilterSearch {...search} />
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-slot="filter-toolbar-more"
          aria-haspopup="dialog"
          aria-expanded={sheet === 'open'}
          aria-label={
            count
              ? t('common.patterns.filterBar.openCount', { count })
              : undefined
          }
          className="text-xs font-normal md:hidden"
          onPointerDown={warmSheet}
          onFocus={warmSheet}
          onClick={() => setSheet('open')}
        >
          <ListFilter className="size-icon-sm" aria-hidden="true" />
          {t('common.patterns.filterBar.open')}
          {count ? <span className="filter-count">{count}</span> : null}
        </Button>
        <div className="hidden min-w-0 flex-1 flex-wrap items-center gap-space-sm md:flex">
          {shown.map((filter) => (
            <FilterChip
              key={filter.key}
              filter={filter}
              summary="count"
              onChange={(value) => onFilterChange(filter.key, value)}
            />
          ))}
          <span className="min-w-0 flex-1" aria-hidden="true" />
          <FilterSortMenu sort={sort} display={display} />
          {view ? (
            <ViewSwitch value={view.value} onChange={view.onChange} />
          ) : null}
        </div>
      </div>

      <div className="filter-values" inert={!count}>
        <div>
          <HeldContent open={count > 0}>
            <div className="filter-values-row">
              <ul
                aria-label={t('common.patterns.filterBar.chosen')}
                className="flex items-center gap-space-xs"
              >
                {chosen.map(({ filter, value, label }, index) => (
                  <li key={`${filter.key}/${value}`}>
                    <button
                      type="button"
                      data-slot="filter-value"
                      aria-label={t('common.patterns.filterBar.remove', {
                        filter: filter.label,
                        value: label,
                      })}
                      className="filter-value focus-ring"
                      onClick={() => {
                        removed.current = { index, key: filter.key }
                        onFilterChange(
                          filter.key,
                          filter.value.filter((item) => item !== value),
                        )
                      }}
                    >
                      <span className="text-fg-subtle">{filter.label}</span>
                      <span className="max-w-48 truncate">{label}</span>
                      <X className="size-icon-xs shrink-0" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="shrink-0 text-xs text-fg-muted"
                onClick={() => {
                  removed.current = { index: 0, key: chosen[0].filter.key }
                  onClearFilters()
                }}
              >
                {t('common.patterns.filterBar.clearFilters')}
              </Button>
            </div>
          </HeldContent>
        </div>
      </div>

      {sheet ? (
        <FilterSheet
          open={sheet === 'open'}
          onOpenChange={(open) => setSheet(open ? 'open' : 'closed')}
          filters={shown}
          onFilterChange={onFilterChange}
          onClearFilters={count ? onClearFilters : undefined}
          sort={sort}
          display={display}
          view={view}
          resultLabel={resultLabel}
        />
      ) : null}
    </div>
  )
}
