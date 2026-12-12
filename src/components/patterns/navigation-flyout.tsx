import * as React from 'react'
import { Popover, PopoverContent } from '@/components/ui/popover'
import { Slot } from '@/components/ui/slot'

interface NavigationFlyoutProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  label: string
  children: React.ReactElement
  content: React.ReactNode
}

function firstDestination(panel: HTMLElement | null) {
  // The shared quick actions precede the section links in DOM order.
  // ArrowRight enters the section. Shift+Tab still reaches its actions.
  return (
    panel?.querySelector<HTMLElement>('nav a[href]') ??
    panel?.querySelector<HTMLElement>(
      'a[href],button:not([disabled]),input:not([disabled])',
    )
  )
}

/** Hover previews do not move focus; ArrowRight opens the same panel for keyboard navigation. */
export const NavigationFlyout = ({
  open,
  onOpenChange,
  label,
  children,
  content,
}: NavigationFlyoutProps) => {
  const anchor = React.useRef<HTMLElement>(null)
  const panel = React.useRef<HTMLDivElement>(null)
  const panelId = React.useId()
  const keyboard = React.useRef(false)
  const closing = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const cancelClose = () => {
    if (closing.current) clearTimeout(closing.current)
  }
  const scheduleClose = () => {
    cancelClose()
    if (keyboard.current) return
    closing.current = setTimeout(() => onOpenChange(false), 140)
  }
  React.useEffect(
    () => () => {
      if (closing.current) clearTimeout(closing.current)
    },
    [],
  )
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <Slot
        ref={anchor}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-keyshortcuts="ArrowRight"
        onPointerEnter={(event) => {
          if (event.pointerType !== 'mouse') return
          if (!open) keyboard.current = false
          cancelClose()
          onOpenChange(true)
        }}
        onPointerLeave={scheduleClose}
        onKeyDown={(event) => {
          if (
            event.key === 'ArrowRight' &&
            !event.defaultPrevented &&
            !event.altKey &&
            !event.metaKey &&
            !event.ctrlKey
          ) {
            event.preventDefault()
            cancelClose()
            keyboard.current = true
            // A preview opened by hover is already mounted, so its
            // initialFocus hook will not run again.
            if (open)
              (firstDestination(panel.current) ?? panel.current)?.focus()
            else onOpenChange(true)
          }
        }}
      >
        {children}
      </Slot>
      <PopoverContent
        id={panelId}
        data-navigation-flyout=""
        anchor={anchor}
        positionerClassName="z-40"
        ref={panel}
        side="right"
        align="start"
        sideOffset={8}
        collisionPadding={8}
        aria-label={label}
        onPointerEnter={cancelClose}
        onPointerLeave={scheduleClose}
        initialFocus={() =>
          keyboard.current && (firstDestination(panel.current) ?? true)
        }
        finalFocus={() => keyboard.current && (anchor.current ?? false)}
        className="flex w-[calc(16rem*var(--text-scale,1))] flex-col overflow-hidden bg-canvas p-0 shadow-elevation-high"
      >
        {content}
      </PopoverContent>
    </Popover>
  )
}
