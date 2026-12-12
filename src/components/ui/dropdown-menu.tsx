import type { ComponentPropsWithRef, ReactNode } from 'react'
import { Menu } from '@base-ui/react/menu'
import { cn } from '@/lib/utils'
import {
  ActionMenu,
  ActionMenuContent,
  ActionMenuLabel,
  ActionMenuSeparator,
  ActionMenuShortcut,
  ActionMenuTrigger,
  menuItemClass,
} from './action-menu'

/** The button-based API used by existing document and conversation actions. */
export const DropdownMenu = ActionMenu
export const DropdownMenuTrigger = ActionMenuTrigger
export const DropdownMenuLabel = ActionMenuLabel
export const DropdownMenuSeparator = ActionMenuSeparator
export const DropdownMenuShortcut = ActionMenuShortcut

export type DropdownMenuProps = ComponentPropsWithRef<typeof DropdownMenu>
export type DropdownMenuTriggerProps = ComponentPropsWithRef<
  typeof DropdownMenuTrigger
>
export type DropdownMenuLabelProps = ComponentPropsWithRef<
  typeof DropdownMenuLabel
>

export interface DropdownMenuContentProps {
  align?: 'left' | 'right'
  className?: string
  children: ReactNode
}

export function DropdownMenuContent({
  align = 'right',
  className,
  children,
}: DropdownMenuContentProps) {
  return (
    <ActionMenuContent
      align={align === 'right' ? 'end' : 'start'}
      sideOffset={8}
      className={cn('min-w-44', className)}
    >
      {children}
    </ActionMenuContent>
  )
}

export type DropdownMenuItemProps = ComponentPropsWithRef<'button'>

export function DropdownMenuItem({
  className,
  disabled,
  type = 'button',
  ...props
}: DropdownMenuItemProps) {
  return (
    <Menu.Item
      nativeButton
      disabled={disabled}
      render={<button type={type} disabled={disabled} {...props} />}
      className={cn(
        menuItemClass,
        'w-full text-left [&_svg]:text-fg-muted [&_svg:not([class*=size-])]:size-icon-sm',
        className,
      )}
    />
  )
}
