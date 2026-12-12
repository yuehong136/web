import * as React from 'react'
import { Select as Primitive } from '@base-ui/react/select'
import { Check, ChevronDown, ChevronUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { useNearestPortalTheme, usePortalContainer } from './portal-theme'
import { selectMotionClass } from './overlay-motion'

export interface SelectProps {
  value?: string
  onValueChange?: (value: string) => void
  placeholder?: string
  children?: React.ReactNode
  disabled?: boolean
  name?: string
  form?: string
  required?: boolean
  autoComplete?: string
}

export interface SelectTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children?: React.ReactNode
}

export interface SelectContentProps {
  children?: React.ReactNode
  className?: string
}

export interface SelectItemProps extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  'children'
> {
  value: string
  children?: React.ReactNode
  disabled?: boolean
}

export interface SelectValueProps {
  placeholder?: string
  className?: string
}

interface SelectContextValue {
  label: React.ReactNode
  placeholder?: string
  open: boolean
  dialog?: HTMLDialogElement
  rootRef: React.RefObject<HTMLDivElement | null>
}

const SelectContext = React.createContext<SelectContextValue | null>(null)

function useSelectContext(component: string) {
  const context = React.useContext(SelectContext)
  if (!context) throw new Error(`${component} must be used within Select`)
  return context
}

// Base UI mounts the list on demand. Read the declarative options (including
// groups and fragments) without mounting every option just to show its label.
function findSelection(children: React.ReactNode, value: string) {
  let selected: SelectItemProps | undefined
  let disabled = false
  function visit(node: React.ReactNode) {
    if (
      !React.isValidElement<{ children?: React.ReactNode; disabled?: boolean }>(
        node,
      )
    )
      return
    if (node.type === SelectTrigger) {
      disabled = Boolean(node.props.disabled)
    } else if (node.type === SelectItem) {
      const option = node.props as SelectItemProps
      if (value && option.value === value) selected = option
    } else if (node.type !== Select) {
      React.Children.forEach(node.props.children, visit)
    }
  }
  React.Children.forEach(children, visit)
  return { selected, disabled }
}

export function Select({
  value = '',
  onValueChange,
  placeholder,
  children,
  disabled: disabledProp,
  ...input
}: SelectProps) {
  const rootRef = React.useRef<HTMLDivElement>(null)
  const typing = React.useRef<KeyboardEvent | null>(null)
  const [open, setOpen] = React.useState(false)
  const [dialog, setDialog] = React.useState<HTMLDialogElement>()
  const selection = React.useMemo(
    () => findSelection(children, value),
    [children, value],
  )
  const disabled = disabledProp || selection.disabled
  if (disabled && open) setOpen(false)

  // Remember only this selection. Filtering may temporarily remove the option,
  // while changing the controlled ID must never reveal a previous label.
  const label = selection.selected?.children
  const [last, setLast] = React.useState({ value, label })
  if (last.value !== value || (label != null && label !== last.label)) {
    setLast({ value, label })
  }
  const display = value
    ? (label ?? (value === last.value ? last.label : null) ?? value)
    : null
  const context = React.useMemo(
    () => ({ label: display, placeholder, open, dialog, rootRef }),
    [display, placeholder, open, dialog],
  )

  return (
    <SelectContext.Provider value={context}>
      <div
        ref={rootRef}
        className="relative min-w-0"
        onKeyDownCapture={(event) => {
          typing.current =
            !open && event.key.length === 1 ? event.nativeEvent : null
        }}
      >
        <Primitive.Root<string>
          {...input}
          value={value || null}
          onValueChange={(next, details) => {
            // Closed typeahead and automatic resets when options change both
            // report "none". Only the former runs during a key dispatch.
            const picked =
              details.reason === 'item-press' ||
              typing.current?.currentTarget ||
              details.event.type === 'input' ||
              details.event.type === 'change'
            typing.current = null
            if (!picked || disabled || !next || next === value) {
              details.cancel()
              return
            }
            onValueChange?.(next)
          }}
          open={open}
          onOpenChange={(next) => {
            if (next) {
              // Hand-written native dialogs also make body portals inert.
              setDialog(
                rootRef.current?.closest<HTMLDialogElement>('dialog[open]') ??
                  undefined,
              )
            }
            setOpen(next)
          }}
          disabled={disabled}
        >
          {children}
        </Primitive.Root>
      </div>
    </SelectContext.Provider>
  )
}

export const SelectTrigger = React.forwardRef<
  HTMLButtonElement,
  SelectTriggerProps
>(({ className, children, onKeyDown, ...props }, ref) => (
  <Primitive.Trigger
    ref={ref}
    type="button"
    className={cn(
      'group flex min-h-[var(--control-height)] w-full min-w-0 items-center justify-between gap-space-sm rounded-radius-md border border-line bg-surface px-[var(--control-padding-x)] py-space-2xs text-left text-sm text-fg outline-hidden transition-colors duration-(--motion-fast) hover:border-line-strong motion-reduce:transition-none',
      'focus:border-line-focus focus-visible:ring-1 focus-visible:ring-line-focus data-popup-open:border-line-focus',
      'disabled:cursor-not-allowed disabled:opacity-50',
      className,
    )}
    onKeyDown={(event) => {
      onKeyDown?.(event)
      if (
        event.defaultPrevented ||
        event.nativeEvent.isComposing ||
        event.keyCode === 229
      )
        event.preventBaseUIHandler()
    }}
    {...props}
  >
    {children}
    <ChevronDown
      aria-hidden
      className="size-icon-sm shrink-0 text-fg-subtle transition-transform group-data-popup-open:rotate-180 motion-reduce:transition-none"
    />
  </Primitive.Trigger>
))
SelectTrigger.displayName = 'SelectTrigger'

export function SelectValue({ placeholder, className }: SelectValueProps) {
  const { t } = useTranslation()
  const { label, placeholder: selectPlaceholder } =
    useSelectContext('SelectValue')
  return (
    <Primitive.Value className={cn('min-w-0 flex-1 truncate', className)}>
      {label ?? (
        <span className="text-fg-subtle">
          {placeholder || selectPlaceholder || t('common.selectPlaceholder')}
        </span>
      )}
    </Primitive.Value>
  )
}

const scrollArrow =
  'flex shrink-0 cursor-default items-center justify-center py-space-xs'

export function SelectContent({ children, className }: SelectContentProps) {
  const { open, rootRef, dialog } = useSelectContext('SelectContent')
  const scope = usePortalContainer()
  const theme = useNearestPortalTheme(rootRef, open)
  const container = dialog && !dialog.contains(scope ?? null) ? dialog : scope

  return (
    <Primitive.Portal container={container}>
      <Primitive.Positioner
        side="bottom"
        align="start"
        sideOffset={4}
        alignItemWithTrigger={false}
        className="z-[1000] max-w-(--available-width)"
      >
        <Primitive.Popup
          data-theme={theme}
          className={cn(
            'relative flex max-h-[min(15rem,var(--available-height))] max-w-(--available-width) min-w-[min(var(--anchor-width),var(--available-width))] flex-col overflow-hidden rounded-radius-xl border border-line bg-overlay text-sm text-fg shadow-elevation-medium',
            selectMotionClass,
            className,
          )}
        >
          <Primitive.ScrollUpArrow className={scrollArrow}>
            <ChevronUp aria-hidden className="size-icon-sm" />
          </Primitive.ScrollUpArrow>
          <Primitive.List className="min-h-0 overflow-y-auto overscroll-contain p-space-xs">
            {children}
          </Primitive.List>
          <Primitive.ScrollDownArrow className={scrollArrow}>
            <ChevronDown aria-hidden className="size-icon-sm" />
          </Primitive.ScrollDownArrow>
        </Primitive.Popup>
      </Primitive.Positioner>
    </Primitive.Portal>
  )
}

export const SelectItem = React.forwardRef<HTMLDivElement, SelectItemProps>(
  ({ value, children, className, ...props }, ref) => (
    <Primitive.Item
      ref={ref}
      value={value}
      className={cn(
        'relative flex min-h-[var(--control-height)] w-full cursor-pointer items-center rounded-radius-md py-space-xs pr-space-sm pl-space-xl text-sm text-fg outline-hidden select-none',
        'data-highlighted:bg-fill-hover data-selected:font-medium data-selected:text-accent-fg',
        'data-disabled:cursor-not-allowed data-disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <Primitive.ItemIndicator className="absolute left-space-sm flex size-icon-sm items-center justify-center text-accent-solid">
        <Check aria-hidden className="size-icon-sm" />
      </Primitive.ItemIndicator>
      <Primitive.ItemText className="min-w-0 wrap-anywhere">
        {children}
      </Primitive.ItemText>
    </Primitive.Item>
  ),
)
SelectItem.displayName = 'SelectItem'

export const SelectGroup = Primitive.Group

/** Must sit inside a SelectGroup, which it labels. */
export function SelectLabel({ children, className }: SelectContentProps) {
  return (
    <Primitive.GroupLabel
      className={cn(
        'pt-space-sm pr-space-sm pb-space-2xs pl-space-xl text-xs font-medium text-fg-subtle',
        className,
      )}
    >
      {children}
    </Primitive.GroupLabel>
  )
}

export function SelectSeparator({ className }: { className?: string }) {
  return (
    <Primitive.Separator
      className={cn('-mx-space-xs my-space-xs h-px bg-line', className)}
    />
  )
}
