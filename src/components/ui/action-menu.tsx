import { isValidElement, type ComponentPropsWithRef } from 'react'
import { Menu } from '@base-ui/react/menu'
import { Check, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useActivePortalTheme, usePortalContainer } from './portal-theme'
import { dropdownMotionClass } from './overlay-motion'

export function ActionMenu({
  onOpenChange,
  ...props
}: Omit<Menu.Root.Props, 'onOpenChange'> & {
  onOpenChange?: (open: boolean) => void
}) {
  return <Menu.Root {...props} onOpenChange={(open) => onOpenChange?.(open)} />
}

export const ActionMenuGroup = Menu.Group
export const ActionMenuSub = Menu.SubmenuRoot

/** A single trigger node, including when composed with a tooltip or a Button. */
export function ActionMenuTrigger({
  asChild,
  children,
  render,
  onClick,
  ...props
}: ComponentPropsWithRef<typeof Menu.Trigger> & { asChild?: boolean }) {
  const child = asChild && isValidElement(children) ? children : undefined
  return (
    <Menu.Trigger
      {...props}
      render={child ?? render}
      onClick={(event) => {
        // Opening a menu must not activate the row or card hosting the button.
        event.stopPropagation()
        onClick?.(event)
      }}
    >
      {child ? undefined : children}
    </Menu.Trigger>
  )
}

export const menuContentClass =
  'max-h-(--available-height) min-w-48 max-w-(--available-width) overflow-y-auto rounded-radius-xl border border-line bg-overlay p-space-xs text-sm text-fg shadow-elevation-medium outline-hidden'

export const menuItemClass =
  'relative flex min-h-[var(--control-height)] cursor-default items-center gap-space-sm rounded-radius-md px-space-sm py-space-xs text-sm text-fg outline-hidden select-none data-highlighted:bg-fill-hover data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:shrink-0'

export const menuLabelClass =
  'px-space-sm pt-space-sm pb-space-2xs text-xs font-medium text-fg-subtle'

export const menuSeparatorClass = '-mx-space-xs my-space-xs h-px bg-line'

export const menuShortcutClass =
  'ml-auto shrink-0 pl-space-md font-mono text-xs text-fg-subtle'

type PopupProps = Omit<
  ComponentPropsWithRef<typeof Menu.Popup>,
  'className'
> & {
  className?: string
}

type MenuContentProps = PopupProps &
  Pick<
    Menu.Positioner.Props,
    | 'align'
    | 'alignOffset'
    | 'anchor'
    | 'collisionPadding'
    | 'side'
    | 'sideOffset'
  >

/** Subscribe to theme changes inside the portal so closed rows have no observers. */
function MenuPopup({ className, onClick, ...props }: PopupProps) {
  const theme = useActivePortalTheme(true)
  return (
    <Menu.Popup
      data-theme={theme}
      className={cn(menuContentClass, dropdownMotionClass, className)}
      onClick={(event) => {
        event.stopPropagation()
        onClick?.(event)
      }}
      {...props}
    />
  )
}

export function ActionMenuContent({
  align,
  alignOffset,
  anchor,
  collisionPadding = 8,
  side,
  sideOffset = 6,
  ...props
}: MenuContentProps) {
  const container = usePortalContainer()
  return (
    <Menu.Portal container={container}>
      <Menu.Positioner
        className="z-50"
        data-slot="menu-positioner"
        align={align}
        alignOffset={alignOffset}
        anchor={anchor}
        collisionPadding={collisionPadding}
        side={side}
        sideOffset={sideOffset}
      >
        <MenuPopup {...props} />
      </Menu.Positioner>
    </Menu.Portal>
  )
}

// Base UI detects nested menus and positions them at the inline end.
export const ActionMenuSubContent = ActionMenuContent

export function ActionMenuLabel({
  className,
  ...props
}: ComponentPropsWithRef<'div'>) {
  return <div className={cn(menuLabelClass, className)} {...props} />
}

export function ActionMenuSubTrigger({
  className,
  children,
  ...props
}: Omit<ComponentPropsWithRef<typeof Menu.SubmenuTrigger>, 'className'> & {
  className?: string
}) {
  return (
    <Menu.SubmenuTrigger
      className={cn(menuItemClass, 'data-popup-open:bg-fill-hover', className)}
      {...props}
    >
      {children}
      <ChevronRight
        aria-hidden
        className="ml-auto size-icon-sm shrink-0 text-fg-subtle rtl:rotate-180"
      />
    </Menu.SubmenuTrigger>
  )
}

export function ActionMenuItem({
  asChild,
  children,
  className,
  danger,
  onSelect,
  render,
  ...props
}: Omit<ComponentPropsWithRef<typeof Menu.Item>, 'className' | 'onSelect'> & {
  asChild?: boolean
  className?: string
  danger?: boolean
  onSelect?: Menu.Item.Props['onClick']
}) {
  const child = asChild && isValidElement(children) ? children : undefined
  return (
    <Menu.Item
      render={child ?? render}
      className={cn(
        menuItemClass,
        danger && 'text-danger-fg data-highlighted:bg-danger-soft',
        className,
      )}
      onClick={onSelect}
      {...props}
    >
      {child ? undefined : children}
    </Menu.Item>
  )
}

export function ActionMenuRadioGroup({
  onValueChange,
  ...props
}: Omit<
  ComponentPropsWithRef<typeof Menu.RadioGroup>,
  'value' | 'defaultValue' | 'onValueChange'
> & {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
}) {
  return (
    <Menu.RadioGroup
      {...props}
      onValueChange={(value: string) => onValueChange?.(value)}
    />
  )
}

function SelectionMark() {
  return <Check aria-hidden className="size-icon-sm text-accent-solid" />
}

export function ActionMenuRadioItem({
  className,
  children,
  ...props
}: Omit<ComponentPropsWithRef<typeof Menu.RadioItem>, 'className' | 'value'> & {
  className?: string
  value: string
}) {
  return (
    <Menu.RadioItem
      closeOnClick
      className={cn(menuItemClass, className)}
      {...props}
    >
      {children}
      <span className="ml-auto size-icon-sm">
        <Menu.RadioItemIndicator>
          <SelectionMark />
        </Menu.RadioItemIndicator>
      </span>
    </Menu.RadioItem>
  )
}

export function ActionMenuCheckboxItem({
  className,
  children,
  ...props
}: Omit<ComponentPropsWithRef<typeof Menu.CheckboxItem>, 'className'> & {
  className?: string
}) {
  return (
    <Menu.CheckboxItem
      closeOnClick={false}
      className={cn(menuItemClass, className)}
      {...props}
    >
      {children}
      <span className="ml-auto size-icon-sm">
        <Menu.CheckboxItemIndicator>
          <SelectionMark />
        </Menu.CheckboxItemIndicator>
      </span>
    </Menu.CheckboxItem>
  )
}

export function ActionMenuSeparator({
  className,
  ...props
}: Omit<ComponentPropsWithRef<typeof Menu.Separator>, 'className'> & {
  className?: string
}) {
  return (
    <Menu.Separator className={cn(menuSeparatorClass, className)} {...props} />
  )
}

/** Trailing key hint inside a menu item, e.g. Ctrl+Enter. */
export function ActionMenuShortcut({
  className,
  ...props
}: ComponentPropsWithRef<'span'>) {
  return <span className={cn(menuShortcutClass, className)} {...props} />
}
