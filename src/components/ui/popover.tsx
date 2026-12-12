import * as React from 'react'
import { Popover as Primitive } from '@base-ui/react/popover'
import { cn } from '@/lib/utils'
import { usePortalContainer } from './portal-theme'
import { popoverMotionClass } from './overlay-motion'

export const Popover = Primitive.Root

type TriggerProps = Primitive.Trigger.Props & {
  asChild?: boolean
  ref?: React.Ref<HTMLElement>
}

/** Keep a single interactive node and its existing handlers and ref. */
export function PopoverTrigger({
  asChild,
  children,
  render,
  ...props
}: TriggerProps) {
  const element =
    asChild && React.isValidElement(children) ? children : undefined
  return (
    <Primitive.Trigger
      {...props}
      render={element ?? render}
      {...(!element && { children })}
    />
  )
}

type ContentProps = Omit<Primitive.Popup.Props, 'className'> &
  Pick<
    Primitive.Positioner.Props,
    | 'align'
    | 'alignOffset'
    | 'side'
    | 'sideOffset'
    | 'collisionPadding'
    | 'anchor'
  > & {
    className?: string
    ref?: React.Ref<HTMLDivElement>
    positionerClassName?: string
  }

export function PopoverContent({
  className,
  positionerClassName,
  side = 'bottom',
  align = 'center',
  alignOffset,
  sideOffset = 4,
  collisionPadding = 8,
  anchor,
  ...props
}: ContentProps) {
  const container = usePortalContainer()
  return (
    <Primitive.Portal container={container}>
      <Primitive.Positioner
        className={cn('isolate z-[1000]', positionerClassName)}
        anchor={anchor}
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        collisionPadding={collisionPadding}
      >
        <Primitive.Popup
          className={cn(
            'max-h-(--available-height) w-72 max-w-(--available-width) overflow-auto rounded-radius-xl border border-line bg-overlay p-space-md text-fg shadow-elevation-medium outline-hidden',
            popoverMotionClass,
            className,
          )}
          {...props}
        />
      </Primitive.Positioner>
    </Primitive.Portal>
  )
}
