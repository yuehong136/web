import * as React from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { cn } from '@/lib/utils'
import {
  useActivePortalTheme,
  usePortalContainer,
} from '@/components/ui/portal-theme'
import { dialogOverlayClass } from './dialog'
import { LeavingContent } from './leaving-content'
import { dialogPanelMotionClass } from './overlay-motion'

/** Shared focus scope for modals, including ones nested inside a Sheet. */
export const ModalRoot = Dialog.Root
export const ModalTrigger = Dialog.Trigger
export const ModalClose = Dialog.Close
export const ModalTitle = Dialog.Title
export const ModalDescription = Dialog.Description

type ModalContentProps = Omit<Dialog.Popup.Props, 'className' | 'render'> & {
  className?: string
  backdropClassName?: string
  returnFocus?: HTMLElement | null
}

export const ModalContent = React.forwardRef<HTMLDivElement, ModalContentProps>(
  (props, ref) => {
    const container = usePortalContainer()
    return (
      <Dialog.Portal container={container}>
        <ModalSurface {...props} ref={ref} />
      </Dialog.Portal>
    )
  },
)
ModalContent.displayName = 'ModalContent'

const ModalSurface = React.forwardRef<HTMLDivElement, ModalContentProps>(
  ({ className, backdropClassName, returnFocus, ...props }, ref) => {
    const theme = useActivePortalTheme(true)
    const popupRef = React.useRef<HTMLDivElement>(null)
    React.useImperativeHandle(ref, () => popupRef.current!)
    return (
      <>
        <Dialog.Backdrop
          forceRender
          data-theme={theme}
          className={cn(dialogOverlayClass, 'z-50', backdropClassName)}
        />
        <Dialog.Popup
          ref={popupRef}
          data-theme={theme}
          finalFocus={returnFocus?.isConnected ? () => returnFocus : undefined}
          className={cn(
            'fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-4xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-radius-xl border border-line bg-overlay text-fg shadow-elevation-high outline-hidden',
            dialogPanelMotionClass,
            className,
          )}
          render={({ children, ...popup }, { open }) => (
            <div {...popup}>
              <LeavingContent open={open} popup={popupRef}>
                {children}
              </LeavingContent>
            </div>
          )}
          {...props}
        />
      </>
    )
  },
)
ModalSurface.displayName = 'ModalSurface'
