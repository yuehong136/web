'use client'

import * as React from 'react'
import * as TooltipPrimitive from '@radix-ui/react-tooltip'
import { cn } from '@/lib/utils'
import { CircleHelp } from 'lucide-react'
import { KbdShortcut } from './kbd'
import { tooltipMotionClass } from './overlay-motion'
import { useActivePortalTheme, usePortalContainer } from './portal-theme'

const TooltipProvider = TooltipPrimitive.Provider

const SharedTooltipProviderContext = React.createContext(false)

/**
 * The application's single tooltip provider. `Tooltip` and `FormTooltip`
 * inside it reuse this provider instead of mounting one each.
 */
export function AppTooltipProvider({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <SharedTooltipProviderContext.Provider value>
      <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
    </SharedTooltipProviderContext.Provider>
  )
}

/** Falls back to a provider of its own outside `AppTooltipProvider`. */
function TooltipScope({
  delayDuration,
  children,
}: {
  delayDuration: number
  children: React.ReactNode
}) {
  const shared = React.useContext(SharedTooltipProviderContext)
  if (shared) return <>{children}</>
  return (
    <TooltipProvider delayDuration={delayDuration}>{children}</TooltipProvider>
  )
}

const TooltipRoot = TooltipPrimitive.Root

const TooltipTrigger = TooltipPrimitive.Trigger

/** DreamJira tooltip: a small surface card, not an inverted bubble. */
const tooltipContentClass =
  'z-50 max-w-sm overflow-auto rounded-radius-md border border-line bg-overlay px-space-sm py-space-xs text-xs leading-4 whitespace-pre-wrap text-fg shadow-elevation-medium'

const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 4, ...props }, ref) => (
  <TooltipPrimitive.Content
    ref={ref}
    sideOffset={sideOffset}
    className={cn(tooltipContentClass, tooltipMotionClass, className)}
    {...props}
  />
))
TooltipContent.displayName = TooltipPrimitive.Content.displayName

/**
 * Tooltip content rendered into the theme scope's portal container, for
 * triggers inside clipped or transformed containers such as navigation rails.
 */
const TooltipPortalContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>((props, ref) => {
  const container = usePortalContainer()
  const theme = useActivePortalTheme(true)
  return (
    <TooltipPrimitive.Portal container={container}>
      <TooltipContent ref={ref} data-theme={theme} {...props} />
    </TooltipPrimitive.Portal>
  )
})
TooltipPortalContent.displayName = 'TooltipPortalContent'

const TooltipPortalScopeContext = React.createContext(false)

/**
 * For a region whose boxes clip what they paint and re-base `position: fixed`
 * (containment, `content-visibility`, a transform). A label rendered in place
 * there is put in the wrong spot and cut off, so `Tooltip` and `FormTooltip`
 * inside render into the portal container, as with `portal`.
 */
export function TooltipPortalScope({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <TooltipPortalScopeContext.Provider value>
      {children}
    </TooltipPortalScopeContext.Provider>
  )
}

type TooltipSide = 'top' | 'bottom' | 'left' | 'right'

export interface TooltipProps {
  content: React.ReactNode
  children: React.ReactNode
  /** Preferred side; `position` is the older name for the same prop. */
  side?: TooltipSide
  /** @deprecated Use `side`. */
  position?: TooltipSide
  align?: 'start' | 'center' | 'end'
  sideOffset?: number
  /** Keys shown after the label, e.g. `['Ctrl', 'B']`. */
  shortcut?: string | readonly string[]
  /**
   * Use the child itself as the trigger. Without it the child is wrapped in a
   * span, which suits text and disabled controls that cannot take focus.
   */
  asChild?: boolean
  /** Render the label into the portal container instead of in place. */
  portal?: boolean
  /** Show the child without a tooltip. */
  disabled?: boolean
  delayDuration?: number
  className?: string
  /** @deprecated Has no effect. */
  delayHide?: number
  /** @deprecated Has no effect; use `className`. */
  maxWidth?: string
}

/** One-line API: a label, optional shortcut and side around a trigger. */
export const Tooltip: React.FC<TooltipProps> = ({
  content,
  children,
  side,
  position,
  align,
  sideOffset,
  shortcut,
  asChild = false,
  portal = false,
  disabled = false,
  delayDuration = 200,
  className,
}) => {
  const scoped = React.useContext(TooltipPortalScopeContext)
  if (disabled) return <>{children}</>
  const Content = portal || scoped ? TooltipPortalContent : TooltipContent
  return (
    <TooltipScope delayDuration={delayDuration}>
      <TooltipRoot delayDuration={delayDuration}>
        <TooltipTrigger asChild>
          {asChild ? (
            children
          ) : (
            <span className="inline-flex cursor-help">{children}</span>
          )}
        </TooltipTrigger>
        <Content
          side={side ?? position ?? 'top'}
          align={align}
          sideOffset={sideOffset}
          className={cn(
            shortcut && 'flex items-center gap-space-sm',
            className,
          )}
        >
          {shortcut ? (
            <>
              <span className="min-w-0">{content}</span>
              <KbdShortcut keys={shortcut} />
            </>
          ) : (
            content
          )}
        </Content>
      </TooltipRoot>
    </TooltipScope>
  )
}

// 表单问号提示组件（与 ragflow 一致）
export const FormTooltip: React.FC<{ tooltip: React.ReactNode }> = ({
  tooltip,
}) => {
  const Content = React.useContext(TooltipPortalScopeContext)
    ? TooltipPortalContent
    : TooltipContent
  return (
    <TooltipScope delayDuration={200}>
      <TooltipRoot delayDuration={200}>
        <TooltipTrigger asChild>
          <span
            tabIndex={-1}
            onClick={(e) => {
              e.preventDefault()
            }}
            className="inline-flex cursor-help"
          >
            <CircleHelp className="ml-space-xs size-icon-xs text-fg-subtle transition-colors hover:text-fg-muted" />
          </span>
        </TooltipTrigger>
        <Content>{tooltip}</Content>
      </TooltipRoot>
    </TooltipScope>
  )
}

export {
  TooltipRoot,
  TooltipTrigger,
  TooltipContent,
  TooltipPortalContent,
  TooltipProvider,
}
