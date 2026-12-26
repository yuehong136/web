import * as React from 'react'
import { Dialog as SheetPrimitive } from '@base-ui/react/dialog'
import { useTranslation } from 'react-i18next'
import { cva, type VariantProps } from 'class-variance-authority'
import { X } from 'lucide-react'

import { cn } from './utils'
import { useActivePortalTheme, usePortalContainer } from './portal-theme'
import { scrimMotionClass, sheetMotionClass } from './overlay-motion'

const Sheet = SheetPrimitive.Root

// Keep a single interactive element for callers that compose a Button.
function composeChild(asChild: boolean | undefined, children: React.ReactNode) {
  return asChild && React.isValidElement(children)
    ? { render: children }
    : { children }
}

const SheetTrigger = React.forwardRef<
  HTMLButtonElement,
  SheetPrimitive.Trigger.Props & { asChild?: boolean }
>(({ asChild, children, ...props }, ref) => (
  <SheetPrimitive.Trigger
    ref={ref}
    {...props}
    {...composeChild(asChild, children)}
  />
))
SheetTrigger.displayName = 'SheetTrigger'

const SheetClose = React.forwardRef<
  HTMLButtonElement,
  SheetPrimitive.Close.Props & { asChild?: boolean }
>(({ asChild, children, ...props }, ref) => (
  <SheetPrimitive.Close
    ref={ref}
    {...props}
    {...composeChild(asChild, children)}
  />
))
SheetClose.displayName = 'SheetClose'

const SheetPortal = SheetPrimitive.Portal

const sheetVariants = cva(
  [
    'fixed z-50 gap-space-md border-line bg-surface p-space-lg text-fg shadow-elevation-high',
    sheetMotionClass,
  ],
  {
    variants: {
      side: {
        top: 'inset-x-0 top-0 border-b data-[ending-style]:slide-out-to-top data-[open]:slide-in-from-top',
        bottom:
          'inset-x-0 bottom-0 border-t data-[ending-style]:slide-out-to-bottom data-[open]:slide-in-from-bottom',
        left: 'inset-y-0 left-0 h-full w-3/4 border-r data-[ending-style]:slide-out-to-left data-[open]:slide-in-from-left sm:max-w-sm',
        right:
          'inset-y-0 right-0 h-full w-3/4 border-l data-[ending-style]:slide-out-to-right data-[open]:slide-in-from-right sm:max-w-sm',
      },
    },
    defaultVariants: {
      side: 'right',
    },
  },
)

interface SheetSurfaceProps
  extends
    Omit<SheetPrimitive.Popup.Props, 'className'>,
    VariantProps<typeof sheetVariants> {
  className?: string
  showCloseButton?: boolean
  showOverlay?: boolean
  closeLabel?: string
}

interface SheetContentProps extends SheetSurfaceProps {
  /** Draws the sheet inside this element instead of over the page. */
  container?: HTMLElement | null
}

const SheetSurface = React.forwardRef<
  React.ComponentRef<typeof SheetPrimitive.Popup>,
  SheetSurfaceProps
>(
  (
    {
      side = 'right',
      className,
      children,
      showCloseButton = true,
      showOverlay = true,
      closeLabel,
      ...props
    },
    ref,
  ) => {
    const { t } = useTranslation()
    const theme = useActivePortalTheme(true)

    return (
      <>
        {showOverlay ? <SheetOverlay forceRender data-theme={theme} /> : null}
        <SheetPrimitive.Popup
          ref={ref}
          data-theme={theme}
          className={cn(sheetVariants({ side }), className)}
          {...props}
        >
          {children}
          {showCloseButton && (
            <SheetPrimitive.Close className="absolute top-space-base right-space-base inline-flex size-[var(--control-height)] items-center justify-center rounded-radius-md text-fg-muted outline-hidden transition-colors hover:bg-fill-hover hover:text-fg focus-visible:ring-2 focus-visible:ring-line-focus disabled:pointer-events-none">
              <X className="size-icon-sm" aria-hidden="true" />
              <span className="sr-only">{closeLabel ?? t('common.close')}</span>
            </SheetPrimitive.Close>
          )}
        </SheetPrimitive.Popup>
      </>
    )
  },
)
SheetSurface.displayName = 'SheetSurface'

const SheetContent = React.forwardRef<
  React.ComponentRef<typeof SheetPrimitive.Popup>,
  SheetContentProps
>(({ container, ...props }, ref) => {
  const inherited = usePortalContainer()
  return (
    <SheetPortal container={container ?? inherited}>
      <SheetSurface {...props} ref={ref} />
    </SheetPortal>
  )
})
SheetContent.displayName = SheetPrimitive.Popup.displayName

const SheetOverlay = React.forwardRef<
  React.ComponentRef<typeof SheetPrimitive.Backdrop>,
  Omit<SheetPrimitive.Backdrop.Props, 'className'> & { className?: string }
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Backdrop
    className={cn('fixed inset-0 z-50 bg-scrim', scrimMotionClass, className)}
    {...props}
    ref={ref}
  />
))
SheetOverlay.displayName = SheetPrimitive.Backdrop.displayName

const SheetHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      'flex flex-col gap-space-xs pr-space-2xl text-center sm:text-left',
      className,
    )}
    {...props}
  />
)
SheetHeader.displayName = 'SheetHeader'

const SheetFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      'flex flex-col-reverse gap-space-sm sm:flex-row sm:justify-end',
      className,
    )}
    {...props}
  />
)
SheetFooter.displayName = 'SheetFooter'

const SheetTitle = React.forwardRef<
  React.ComponentRef<typeof SheetPrimitive.Title>,
  Omit<SheetPrimitive.Title.Props, 'className'> & {
    className?: string
    asChild?: boolean
  }
>(({ className, asChild, children, ...props }, ref) => (
  <SheetPrimitive.Title
    ref={ref}
    className={cn('text-lg leading-7 font-semibold text-fg', className)}
    {...props}
    {...composeChild(asChild, children)}
  />
))
SheetTitle.displayName = SheetPrimitive.Title.displayName

const SheetDescription = React.forwardRef<
  React.ComponentRef<typeof SheetPrimitive.Description>,
  Omit<SheetPrimitive.Description.Props, 'className'> & { className?: string }
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Description
    ref={ref}
    className={cn('text-sm text-fg-muted', className)}
    {...props}
  />
))
SheetDescription.displayName = SheetPrimitive.Description.displayName

export {
  Sheet,
  SheetPortal,
  SheetOverlay,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
}
