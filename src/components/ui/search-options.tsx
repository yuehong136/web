import { useMemo } from 'react'
import { Check } from 'lucide-react'
import { Command } from './command'
import {
  buildSearchGroups,
  type SelectOptionGroup,
} from './select-with-search.utils'

interface SearchOptionsProps {
  options: SelectOptionGroup[]
  selection: string | string[]
  onSelect: (value: string) => void
  placeholder: string
  emptyText: string
}

export function SearchOptions({
  options,
  selection,
  onSelect,
  placeholder,
  emptyText,
}: SearchOptionsProps) {
  const groups = useMemo(() => buildSearchGroups(options), [options])
  const selected = (value: string) =>
    Array.isArray(selection) ? selection.includes(value) : value === selection
  return (
    <Command
      groups={groups}
      multiple={Array.isArray(selection)}
      isSelected={(item) => selected(item.value)}
      onSelect={(item) => onSelect(item.value)}
      searchText={(item) => item.searchText}
      input={{ placeholder }}
      listClassName="max-h-96 scroll-py-2"
      empty={emptyText}
    >
      {(item) => (
        <>
          {item.icon && (
            <span
              aria-hidden
              className="flex size-8 shrink-0 items-center justify-center rounded-radius-md bg-sunken [&_svg]:size-5"
            >
              {item.icon}
            </span>
          )}
          <span className="min-w-0 flex-1 space-y-1 text-left">
            <span className="block truncate leading-5">{item.label}</span>
            {item.description && (
              <span className="block text-xs text-fg-muted">
                {item.description}
              </span>
            )}
          </span>
          {selected(item.value) && (
            <Check
              aria-hidden
              className="ml-auto size-icon-sm text-accent-fg"
            />
          )}
        </>
      )}
    </Command>
  )
}
