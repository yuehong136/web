import type { ComponentPropsWithRef } from 'react'
import { ContextMenu as Primitive } from '@base-ui/react/context-menu'
import {
  ActionMenuContent,
  ActionMenuItem,
  ActionMenuLabel,
  ActionMenuSeparator,
} from './action-menu'

export const ContextMenu = Primitive.Root
export const ContextMenuTrigger = Primitive.Trigger
export const ContextMenuGroup = Primitive.Group
export const ContextMenuPortal = Primitive.Portal
export const ContextMenuSub = Primitive.SubmenuRoot
export const ContextMenuRadioGroup = Primitive.RadioGroup
export const ContextMenuItem = ActionMenuItem
export const ContextMenuSeparator = ActionMenuSeparator
export const ContextMenuLabel = ActionMenuLabel

/** Menu.Positioner uses the pointer anchor supplied by the context menu root. */
export function ContextMenuContent(
  props: ComponentPropsWithRef<typeof ActionMenuContent>,
) {
  return <ActionMenuContent sideOffset={0} {...props} />
}
