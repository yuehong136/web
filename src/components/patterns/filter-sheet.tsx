import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import type { FilterOption } from './filter-chip'
import type { FilterToolbarProps } from './filter-toolbar'
import './filter-sheet.css'

export type FilterSheetProps = Omit<
  FilterToolbarProps,
  'search' | 'onClearFilters'
> & {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Left out while nothing is chosen. */
  onClearFilters?: () => void
}

/** More than this waits behind "show all". */
const SHORT_LIST = 18

/** One question of the sheet: native radios or checkboxes drawn as pills. */
function Choices({
  label,
  options,
  value,
  multiple = false,
  onChange,
}: {
  label: string
  options: FilterOption[]
  value: string[]
  multiple?: boolean
  onChange: (value: string[]) => void
}) {
  const { t } = useTranslation()
  const name = useId()
  const [all, setAll] = useState(false)
  const visible = all
    ? options
    : options.filter(
        (option, index) => index < SHORT_LIST || value.includes(option.value),
      )
  return (
    <fieldset className="min-w-0">
      <legend className="mb-space-sm text-xs font-medium text-fg-subtle">
        {label}
      </legend>
      <div className="flex flex-wrap gap-space-sm">
        {visible.map((option) => (
          <label key={option.value} className="filter-pill">
            <input
              className="sr-only"
              type={multiple ? 'checkbox' : 'radio'}
              name={name}
              value={option.value}
              checked={
                value.includes(option.value) ||
                (!multiple && !value.length && !option.value)
              }
              onChange={() => {
                if (!multiple) onChange(option.value ? [option.value] : [])
                else if (value.includes(option.value))
                  onChange(value.filter((item) => item !== option.value))
                else onChange([...value, option.value])
              }}
            />
            <span>
              {option.label}
              {option.count === undefined ? null : (
                <small className="pl-space-xs text-xs tabular-nums opacity-70">
                  {option.count}
                </small>
              )}
            </span>
          </label>
        ))}
        {visible.length < options.length ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setAll(true)}
          >
            {t('common.patterns.filterBar.showAll', { count: options.length })}
          </Button>
        ) : null}
      </div>
    </fieldset>
  )
}

/** The toolbar's controls on a phone. Every choice applies at once. */
export function FilterSheet({
  open,
  onOpenChange,
  filters,
  onFilterChange,
  onClearFilters,
  sort,
  display = [],
  view,
  resultLabel,
}: FilterSheetProps) {
  const { t } = useTranslation()
  const close = useRef<HTMLButtonElement>(null)
  const choices = [
    ...(sort
      ? [
          {
            ...sort,
            key: 'sort',
            label: sort.label ?? t('common.patterns.filterBar.sort'),
          },
        ]
      : []),
    ...display,
    ...(view
      ? [
          {
            key: 'view',
            label: t('common.patterns.view.label'),
            value: view.value,
            options: [
              { value: 'list', label: t('common.patterns.view.list') },
              { value: 'grid', label: t('common.patterns.view.grid') },
            ],
            onChange: (value: string) =>
              view.onChange(value === 'grid' ? 'grid' : 'list'),
          },
        ]
      : []),
  ]
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        aria-describedby={undefined}
        className="filter-sheet p-0"
      >
        <SheetHeader className="px-space-md pt-space-md pb-space-sm text-start">
          <SheetTitle>{t('common.patterns.filterBar.sheetTitle')}</SheetTitle>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-space-lg overflow-y-auto overscroll-contain px-space-md pt-space-sm pb-space-lg">
          {filters.map((filter) => {
            const single = filter.selection === 'single'
            return (
              <Choices
                key={filter.key}
                label={filter.label}
                value={filter.value}
                multiple={!single}
                options={
                  single
                    ? [
                        {
                          value: '',
                          label: t('common.patterns.filterBar.any'),
                        },
                        ...filter.options,
                      ]
                    : filter.options
                }
                onChange={(value) => onFilterChange(filter.key, value)}
              />
            )
          })}
          {choices.map((group) => (
            <Choices
              key={group.key}
              label={group.label}
              value={[group.value]}
              options={group.options}
              onChange={([value]) => group.onChange(value)}
            />
          ))}
        </div>
        <SheetFooter className="flex-row border-t border-line-subtle p-space-md">
          <Button
            type="button"
            variant="outline"
            disabled={!onClearFilters}
            onClick={() => {
              onClearFilters?.()
              // Disabled from here on, this button would drop the focus.
              close.current?.focus()
            }}
          >
            {t('common.patterns.filterBar.clearFilters')}
          </Button>
          <Button
            ref={close}
            type="button"
            className="flex-1"
            onClick={() => onOpenChange(false)}
          >
            {resultLabel ?? t('common.patterns.filterBar.done')}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
