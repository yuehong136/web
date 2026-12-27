import { Autocomplete } from '@base-ui/react/autocomplete'
import { Search } from 'lucide-react'
import { useEffect, useRef, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface CommandEntry {
  value: string
  disabled?: boolean
  /** Match a structured search locally, or return undefined for normal text matching.
   * Input is trimmed, lowercased and NFKC-normalized. */
  matchQuery?: (query: string) => boolean | undefined
}

export interface CommandGroup<Item extends CommandEntry> {
  id: string
  heading?: ReactNode
  className?: string
  items: Item[]
}

interface CommandProps<Item extends CommandEntry> {
  groups: CommandGroup<Item>[]
  /** Omit for remote results or when the owner already filters the groups. */
  searchText?: (item: Item) => string
  searchValue?: string
  onSearchChange?: (value: string) => void
  input: Pick<
    ComponentProps<'input'>,
    'ref' | 'aria-label' | 'aria-describedby' | 'onKeyDown' | 'className'
  > & { placeholder: string }
  actions?: ReactNode
  toolbar?: ReactNode
  multiple?: boolean
  isSelected?: (item: Item) => boolean
  onSelect: (item: Item) => void
  /** The row that Enter would pick, by keyboard, pointer or a new query. */
  onHighlight?: (item: Item | undefined) => void
  children: (item: Item) => ReactNode
  empty: ReactNode
  footer?: ReactNode
  /** The list cannot scroll yet, or its end is within a screenful. */
  onReachEnd?: () => void
  className?: string
  listClassName?: string
}

const normalize = (text: string) => text.normalize('NFKC').toLocaleLowerCase()

/**
 * One search box and a persistent results list inside a dialog or popover.
 * The highlighted row belongs to Base UI. Only an explicit activation can
 * change the owner's selection, which may include IDs outside this page.
 */
export function Command<Item extends CommandEntry>({
  groups,
  input,
  actions,
  toolbar,
  searchText,
  searchValue,
  onSearchChange,
  multiple,
  isSelected,
  onSelect,
  onHighlight,
  children,
  empty,
  footer,
  onReachEnd,
  className,
  listClassName,
}: CommandProps<Item>) {
  const label = input['aria-label'] ?? input.placeholder
  // The query follows the field only once an IME commits its text, so a click
  // before that would act on results of words that are still being chosen.
  const composing = useRef(false)
  // Base UI is given the ids. The row someone moved to is then still the same
  // row, and what Enter picks, when slower results push it down the list.
  const byId = new Map(
    groups.flatMap(({ items }) => items.map((item) => [item.value, item])),
  )
  const listRef = useRef<HTMLDivElement>(null)
  const count = byId.size
  useEffect(() => {
    const list = listRef.current
    if (!onReachEnd || !list || !count) return
    // A remote page can shrink to a single row after local filtering. There
    // is no scroll event to ask for another page until the list overflows.
    const observer = new ResizeObserver(() => {
      if (list.clientHeight > 0 && list.scrollHeight <= list.clientHeight) {
        // Initial observation also reports the current size. Ask only once
        // per page, even if a fast failure arrives before React re-renders.
        observer.disconnect()
        onReachEnd()
      }
    })
    observer.observe(list)
    return () => observer.disconnect()
  }, [count, onReachEnd])

  return (
    <Autocomplete.Root
      inline
      open
      autoHighlight="always"
      keepHighlight
      loopFocus
      items={groups
        .filter((group) => group.items.length > 0)
        .map((group) => ({
          ...group,
          items: group.items.map((item) => item.value),
        }))}
      onItemHighlighted={
        onHighlight &&
        ((id) => onHighlight(id === undefined ? undefined : byId.get(id)))
      }
      value={searchValue}
      onValueChange={(value, details) => {
        if (
          details.reason === 'input-change' ||
          details.reason === 'input-clear'
        ) {
          onSearchChange?.(value)
        } else {
          details.cancel()
        }
      }}
      filter={
        searchText
          ? (id: string, query) => {
              const item = byId.get(id)
              const needle = normalize(query).trim()
              if (!item || !needle) return true
              const match = item.matchQuery?.(needle)
              if (match !== undefined) return match
              const haystack = normalize(searchText(item))
              return needle
                .split(/\s+/)
                .every((term) => haystack.includes(term))
            }
          : null
      }
    >
      <div
        data-command=""
        className={cn(
          'flex min-h-0 w-full flex-col overflow-hidden bg-overlay text-fg',
          className,
        )}
      >
        <div className="flex shrink-0 items-center gap-space-sm border-b border-line-subtle px-space-sm">
          <Search
            aria-hidden
            className="ml-space-xs size-icon-sm shrink-0 text-fg-subtle"
          />
          <Autocomplete.Input
            {...input}
            aria-label={label}
            className={cn(
              'min-h-[var(--control-height-lg)] min-w-0 flex-1 border-0 bg-transparent px-0 py-space-sm text-sm outline-hidden placeholder:text-fg-subtle focus:ring-0',
              input.className,
            )}
            onCompositionStart={() => {
              composing.current = true
            }}
            onCompositionEnd={() => {
              composing.current = false
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || event.keyCode === 229) {
                event.preventBaseUIHandler()
                event.stopPropagation()
                return
              }
              input.onKeyDown?.(event)
              if (event.defaultPrevented) event.preventBaseUIHandler()
              // Never submit an enclosing form, including for an empty list.
              if (event.key === 'Enter') event.preventDefault()
            }}
          />
          {actions}
        </div>
        {toolbar}
        <Autocomplete.Empty className="text-center text-sm text-fg-subtle not-empty:py-space-lg">
          {empty}
        </Autocomplete.Empty>
        <Autocomplete.List
          ref={listRef}
          aria-label={label}
          aria-multiselectable={multiple || undefined}
          className={cn(
            'max-h-72 min-h-0 overflow-x-hidden overflow-y-auto overscroll-contain p-space-xs outline-hidden data-empty:p-0',
            listClassName,
          )}
          onScroll={
            onReachEnd &&
            (({ currentTarget: list }) => {
              if (list.scrollHeight - list.scrollTop < list.clientHeight * 2)
                onReachEnd()
            })
          }
          onWheel={(event) => event.stopPropagation()}
        >
          {(group: Omit<CommandGroup<Item>, 'items'> & { items: string[] }) => (
            <Autocomplete.Group
              key={group.id}
              items={group.items}
              className={group.className}
            >
              {group.heading != null && (
                <Autocomplete.GroupLabel
                  data-command-heading=""
                  className="px-space-sm pt-space-sm pb-space-xs text-xs font-medium text-fg-subtle"
                >
                  {group.heading}
                </Autocomplete.GroupLabel>
              )}
              <Autocomplete.Collection>
                {(id: string) => {
                  const item = byId.get(id)
                  return item ? (
                    <Autocomplete.Item
                      key={id}
                      value={id}
                      data-value={id}
                      disabled={item.disabled}
                      aria-selected={isSelected?.(item)}
                      onClick={(event) => {
                        event.preventBaseUIHandler()
                        if (!item.disabled && !composing.current) onSelect(item)
                      }}
                      className="relative flex min-h-[var(--control-height)] cursor-pointer items-center gap-space-sm rounded-radius-md px-space-sm py-space-xs text-sm outline-hidden select-none aria-selected:bg-accent-soft data-disabled:cursor-not-allowed data-disabled:opacity-50 data-highlighted:bg-fill-hover data-highlighted:text-fg data-highlighted:inset-ring-1 data-highlighted:inset-ring-line-strong [&_svg]:pointer-events-none [&_svg]:shrink-0"
                    >
                      {children(item)}
                    </Autocomplete.Item>
                  ) : null
                }}
              </Autocomplete.Collection>
            </Autocomplete.Group>
          )}
        </Autocomplete.List>
        {footer}
      </div>
    </Autocomplete.Root>
  )
}
