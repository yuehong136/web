/**
 * Adapted from shadcn/ui base-nova (MIT), Copyright (c) 2023 shadcn.
 * https://ui.shadcn.com/r/styles/base-nova/hover-card.json
 * Scope the portal to the active dialog or theme and fit small viewports.
 */

import { PreviewCard as PreviewCardPrimitive } from '@base-ui/react/preview-card'
import { cn } from '@/lib/utils'
import { usePortalContainer } from './portal-theme'
import { popoverMotionClass } from './overlay-motion'

function HoverCard({ ...props }: PreviewCardPrimitive.Root.Props) {
  return <PreviewCardPrimitive.Root data-slot="hover-card" {...props} />
}

function HoverCardTrigger({ ...props }: PreviewCardPrimitive.Trigger.Props) {
  return (
    <PreviewCardPrimitive.Trigger data-slot="hover-card-trigger" {...props} />
  )
}

function HoverCardContent({
  className,
  side = 'bottom',
  sideOffset = 4,
  align = 'center',
  alignOffset = 0,
  ...props
}: Omit<PreviewCardPrimitive.Popup.Props, 'className'> & {
  className?: string
} & Pick<
    PreviewCardPrimitive.Positioner.Props,
    'align' | 'alignOffset' | 'side' | 'sideOffset'
  >) {
  const container = usePortalContainer()
  return (
    <PreviewCardPrimitive.Portal
      container={container}
      data-slot="hover-card-portal"
    >
      <PreviewCardPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        collisionPadding={8}
        className="isolate z-[1000]"
      >
        <PreviewCardPrimitive.Popup
          data-slot="hover-card-content"
          className={cn(
            'max-h-(--available-height) w-64 max-w-(--available-width) overflow-auto rounded-radius-lg border border-line bg-overlay p-space-md text-sm text-fg shadow-elevation-medium outline-hidden',
            popoverMotionClass,
            className,
          )}
          {...props}
        />
      </PreviewCardPrimitive.Positioner>
    </PreviewCardPrimitive.Portal>
  )
}

export { HoverCard, HoverCardTrigger, HoverCardContent }
