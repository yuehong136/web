import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { Tooltip as Primitive } from '@base-ui/react/tooltip'
import { CircleHelp } from 'lucide-react'
import { cn } from '@/lib/utils'
import { KbdShortcut } from './kbd'
import { tooltipMotionClass } from './overlay-motion'
import { usePortalContainer } from './portal-theme'

export { TooltipProvider, AppTooltipProvider } from './tooltip-provider'

// A trigger may already describe validation or a keyboard shortcut. Append
// the id of the actual popup while visible, without a second offscreen copy.
const Description = React.createContext<string | undefined>(undefined)

export function TooltipRoot({
  children,
  canOpen,
}: {
  children: React.ReactNode
  canOpen?: () => boolean
}) {
  const id = React.useId()
  const [open, setOpen] = React.useState(false)
  return (
    <Primitive.Root
      open={open}
      onOpenChange={(next) => setOpen(next && (canOpen?.() ?? true))}
    >
      <Description.Provider value={open ? id : undefined}>
        {children}
      </Description.Provider>
    </Primitive.Root>
  )
}

export function TooltipTrigger({
  asChild,
  children,
  delay,
}: {
  asChild?: boolean
  children: React.ReactNode
  delay?: number
}) {
  const id = React.useContext(Description)
  if (asChild && React.isValidElement<React.AriaAttributes>(children)) {
    const description = children.props['aria-describedby']
    const trigger = id
      ? React.cloneElement(children, {
          'aria-describedby': description ? `${description} ${id}` : id,
        })
      : children
    return <Primitive.Trigger render={trigger} delay={delay} />
  }
  return (
    <Primitive.Trigger type="button" aria-describedby={id} delay={delay}>
      {children}
    </Primitive.Trigger>
  )
}

type TooltipSide = 'top' | 'bottom' | 'left' | 'right'
type Placement = {
  side?: TooltipSide
  align?: 'start' | 'center' | 'end'
  sideOffset?: number
}

export function TooltipContent({
  side = 'top',
  align = 'center',
  sideOffset = 4,
  className,
  children,
  ...props
}: Placement & React.ComponentPropsWithRef<'div'>) {
  const container = usePortalContainer()
  const id = React.useContext(Description)
  return (
    <Primitive.Portal container={container}>
      <Primitive.Positioner
        side={side}
        align={align}
        sideOffset={sideOffset}
        className="z-[1200]"
      >
        <Primitive.Popup
          role="tooltip"
          id={id}
          className={cn(
            'max-h-(--available-height) max-w-[min(24rem,var(--available-width))] overflow-auto rounded-radius-md border border-line bg-overlay px-space-sm py-space-xs text-xs leading-4 whitespace-pre-wrap text-fg shadow-elevation-medium',
            tooltipMotionClass,
            className,
          )}
          {...props}
        >
          {children}
        </Primitive.Popup>
      </Primitive.Positioner>
    </Primitive.Portal>
  )
}

export interface TooltipProps extends Placement {
  content: React.ReactNode
  children: React.ReactNode
  /** @deprecated Use `side`. */
  position?: TooltipSide
  shortcut?: string | readonly string[]
  /** Use the child as the trigger. Wrap text or disabled controls in a span otherwise. */
  asChild?: boolean
  disabled?: boolean
  delayDuration?: number
  className?: string
  /** @deprecated Has no effect. */
  delayHide?: number
  /** @deprecated Use `className`. */
  maxWidth?: string
}

/** Portal every label out of clipped rows, within its theme and modal. */
export function Tooltip({
  content,
  children,
  side,
  position,
  align,
  sideOffset,
  shortcut,
  asChild = false,
  disabled = false,
  delayDuration = 200,
  className,
}: TooltipProps) {
  if (disabled) return <>{children}</>
  return (
    <TooltipRoot>
      <TooltipTrigger asChild delay={delayDuration}>
        {asChild ? (
          children
        ) : (
          <span className="inline-flex cursor-help">{children}</span>
        )}
      </TooltipTrigger>
      <TooltipContent
        side={side ?? position}
        align={align}
        sideOffset={sideOffset}
        className={cn(shortcut && 'flex items-center gap-space-sm', className)}
      >
        {shortcut ? (
          <>
            <span className="min-w-0">{content}</span>
            <KbdShortcut keys={shortcut} />
          </>
        ) : (
          content
        )}
      </TooltipContent>
    </TooltipRoot>
  )
}

export function FormTooltip({ tooltip }: { tooltip: React.ReactNode }) {
  const { t } = useTranslation()
  const id = React.useId()
  const [open, setOpen] = React.useState(false)
  const description = open ? id : undefined
  return (
    <Primitive.Root open={open} onOpenChange={setOpen}>
      <Description.Provider value={description}>
        <Primitive.Trigger
          type="button"
          delay={200}
          closeOnClick={false}
          aria-label={t('common.fieldHelp')}
          aria-describedby={description}
          onClick={() => setOpen((visible) => !visible)}
          className="inline-flex size-6 shrink-0 cursor-help items-center justify-center rounded-radius-sm text-fg-subtle focus-ring transition-colors hover:bg-fill-hover hover:text-fg-muted"
        >
          <CircleHelp aria-hidden className="size-icon-sm" />
        </Primitive.Trigger>
        <TooltipContent>{tooltip}</TooltipContent>
      </Description.Provider>
    </Primitive.Root>
  )
}
