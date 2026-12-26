import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from 'react'
import { Combobox as Primitive } from '@base-ui/react/combobox'
import { Check, ChevronDown, Search } from 'lucide-react'
import { inputVariants } from '@/components/ui/input'
import { popoverMotionClass } from '@/components/ui/overlay-motion'
import {
  useNearestPortalTheme,
  usePortalContainer,
} from '@/components/ui/portal-theme'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'

export interface ComboboxOption {
  value: string
  label: string
  disabled?: boolean
}

export interface ComboboxProps extends Pick<
  ComponentPropsWithoutRef<'input'>,
  'id' | 'aria-describedby' | 'aria-invalid'
> {
  value: ComboboxOption | null
  onValueChange: (option: ComboboxOption) => void
  /** One page of results, already filtered by the caller. */
  options: readonly ComboboxOption[]
  /** The query these results belong to. Keep it separate from the selected ID. */
  search: string
  onSearchChange: (search: string) => void
  onOpenChange?: (open: boolean) => void
  debounceMs?: number
  disabled?: boolean
  loading?: boolean
  label: string
  placeholder: string
  loadingText: string
  emptyText: string
  error?: ReactNode
  footer?: ReactNode
}

const sameOption = (a: ComboboxOption, b: ComboboxOption) => a.value === b.value
const firstAction = (panel: HTMLElement | null) =>
  panel?.querySelector<HTMLButtonElement>('button:enabled')

/** Remote single select. Only an explicit pick may update the submitted value. */
export function Combobox({
  value,
  onValueChange,
  options,
  search,
  onSearchChange,
  onOpenChange,
  debounceMs = 300,
  disabled,
  loading,
  label,
  placeholder,
  loadingText,
  emptyText,
  error,
  footer,
  ...control
}: ComboboxProps) {
  const input = useRef<HTMLInputElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const scope = usePortalContainer()
  // The popup leaves from the container it opened in, with the results it had:
  // closing resets the search, which would refill the list on its way out.
  const [popup, setPopup] = useState<{
    open: boolean
    container?: HTMLElement
    items?: ComboboxProps['options']
  }>({ open: false })
  const [draft, setDraft] = useState(search)
  const [composing, setComposing] = useState(false)
  const open = popup.open && !disabled
  const theme = useNearestPortalTheme(input, open)
  const query = draft.trim()
  const pending = open && query !== search
  const busy = composing || pending || loading
  const items = open ? (busy ? [] : options) : (popup.items ?? options)
  // Escape or an async label lookup restores the selected text without a new
  // focus event. The next keystroke should start a fresh search.
  useLayoutEffect(() => {
    if (!open && input.current === document.activeElement)
      input.current?.select()
  }, [open, value?.label])

  const submitSearch = useEffectEvent(onSearchChange)
  useEffect(() => {
    if (!pending || composing) return
    const timer = window.setTimeout(() => submitSearch(query), debounceMs)
    return () => window.clearTimeout(timer)
  }, [query, pending, composing, debounceMs])

  function handleOpenChange(next: boolean) {
    if (next === open && !disabled) return
    onOpenChange?.(next)
    if (next) {
      // A native modal makes every ancestor portal inert, but a nested
      // ScopedTheme inside the modal must keep its own portal container.
      const dialog = input.current?.closest<HTMLDialogElement>('dialog[open]')
      const container =
        dialog && !dialog.contains(scope ?? null) ? dialog : scope
      setPopup({ open: true, container })
      return
    }
    setPopup({ ...popup, open: false, items })
    setDraft('')
    setComposing(false)
    onSearchChange('')
  }

  const close = useEffectEvent(() => handleOpenChange(false))
  useEffect(() => {
    if (disabled && popup.open) close()
  }, [disabled, popup.open])

  return (
    <Primitive.Root<ComboboxOption>
      value={value}
      items={items}
      filter={null}
      isItemEqualToValue={sameOption}
      disabled={disabled}
      open={open}
      onOpenChange={handleOpenChange}
      inputValue={open ? draft : (value?.label ?? '')}
      onInputValueChange={(text, details) => {
        if (details.reason !== 'input-change') return
        setDraft(text)
        if (!open && !disabled) handleOpenChange(true)
      }}
      onValueChange={(option, details) => {
        if (details.reason !== 'item-press' || !option || busy || disabled) {
          details.cancel()
          return
        }
        onValueChange(option)
      }}
    >
      <Primitive.InputGroup className="relative">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-space-md size-icon-sm -translate-y-1/2 text-fg-subtle"
        />
        <Primitive.Input
          {...control}
          ref={input}
          aria-label={label}
          aria-busy={busy || undefined}
          placeholder={value?.label || placeholder}
          className={cn(inputVariants(), 'px-10')}
          onFocus={(event) => {
            if (!open) event.currentTarget.select()
          }}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={() => setComposing(false)}
          onKeyDown={(event) => {
            if (
              composing ||
              event.nativeEvent.isComposing ||
              event.keyCode === 229
            ) {
              event.preventBaseUIHandler()
              event.stopPropagation()
            } else if (event.key === 'Tab' && !event.shiftKey && open) {
              // The portalled retry/paging buttons follow the results visually
              // but the next control in DOM order belongs to the outer form.
              const action = firstAction(panel.current)
              if (action) {
                event.preventDefault()
                action.focus()
              }
            } else if (event.key === 'Escape' && !open) {
              // Let the surrounding dialog handle the second Escape.
              event.preventBaseUIHandler()
            } else if (event.key === 'Enter') {
              // Enter in a search field must never submit the surrounding form.
              event.preventDefault()
              if (!event.currentTarget.hasAttribute('aria-activedescendant'))
                event.preventBaseUIHandler()
            }
          }}
        />
        <Primitive.Trigger
          aria-label={label}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-radius-md text-fg-muted hover:text-fg disabled:opacity-50"
        >
          {busy ? (
            <Spinner size="sm" />
          ) : (
            <ChevronDown aria-hidden className="size-icon-sm" />
          )}
        </Primitive.Trigger>
      </Primitive.InputGroup>
      <Primitive.Portal container={popup.container}>
        <Primitive.Positioner
          sideOffset={5}
          className="z-[1000] w-(--anchor-width) max-w-(--available-width)"
        >
          <Primitive.Popup
            ref={panel}
            data-theme={theme}
            onKeyDown={(event) => {
              if (
                event.key === 'Tab' &&
                event.shiftKey &&
                event.target === firstAction(panel.current)
              ) {
                event.preventDefault()
                input.current?.focus()
              }
              if (event.key === 'Escape') input.current?.focus()
            }}
            onClickCapture={(event) => {
              // A page change can unmount the active button during the request.
              if (
                event.target instanceof Element &&
                event.target.closest('button')
              )
                input.current?.focus()
            }}
            className={cn(
              'flex max-h-[min(21rem,var(--available-height))] flex-col overflow-hidden rounded-radius-lg border border-line bg-overlay text-sm text-fg shadow-elevation-medium',
              popoverMotionClass,
            )}
          >
            <Primitive.Empty className="text-center text-fg-muted not-empty:p-space-md">
              {busy ? loadingText : !error && emptyText}
            </Primitive.Empty>
            <Primitive.List
              aria-label={label}
              aria-busy={busy || undefined}
              className="min-h-0 overflow-y-auto overscroll-contain p-space-xs empty:p-0"
            >
              {(option: ComboboxOption) => (
                <Primitive.Item
                  key={option.value}
                  value={option}
                  disabled={option.disabled}
                  className="flex min-h-[var(--control-height)] cursor-default items-center justify-between gap-space-sm rounded-radius-md px-space-sm py-space-xs outline-hidden select-none data-disabled:opacity-50 data-highlighted:bg-fill-hover data-selected:text-accent-fg"
                >
                  <span className="min-w-0 truncate">{option.label}</span>
                  <Primitive.ItemIndicator>
                    <Check aria-hidden className="size-icon-sm" />
                  </Primitive.ItemIndicator>
                </Primitive.Item>
              )}
            </Primitive.List>
            {!busy && error}
            {!busy && footer}
          </Primitive.Popup>
        </Primitive.Positioner>
      </Primitive.Portal>
    </Primitive.Root>
  )
}
