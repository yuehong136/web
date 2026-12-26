import * as React from 'react'
import { AlertDialog as Alert } from '@base-ui/react/alert-dialog'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { Button } from './button'
import { Input } from './input'
import { Label } from './label'
import { dialogOverlayClass } from './dialog'
import { LeavingContent } from './leaving-content'
import { dialogPanelMotionClass } from './overlay-motion'
import { useActivePortalTheme, usePortalContainer } from './portal-theme'

export interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: React.ReactNode
  description?: React.ReactNode
  /** Extra content under the description, e.g. the affected item. */
  children?: React.ReactNode
  /** Defaults to "Confirm". */
  confirmLabel?: React.ReactNode
  /** Defaults to "Cancel". */
  cancelLabel?: React.ReactNode
  /**
   * Runs the action. The owner closes the dialog (via `onOpenChange`) once
   * it succeeds, so a failed request keeps the dialog and its input.
   */
  onConfirm: () => void
  /** `destructive` paints the confirm button as a danger action. */
  variant?: 'default' | 'destructive'
  /** While true the buttons and Escape are locked and confirm shows a spinner. */
  pending?: boolean
  /** Keep Cancel available while preconditions such as a source review are checked. */
  confirmDisabled?: boolean
  /** Blocks confirming until this exact text (usually the name) is typed. */
  confirmationText?: string
  /** A leading icon beside the title. */
  icon?: React.ReactNode
  /** Where focus returns on close when the trigger has unmounted (menus). */
  returnFocus?: HTMLElement | null
  className?: string
}

/** An explicit decision. Outside presses never dismiss a confirmation.
 * The caller owns completion so a failed action retains the current input.
 */
export const ConfirmDialog = ({
  open,
  onOpenChange,
  returnFocus,
  ...props
}: ConfirmDialogProps) => {
  const portalContainer = usePortalContainer()
  const theme = useActivePortalTheme(open)
  const contentRef = React.useRef<HTMLDivElement>(null)
  const fieldRef = React.useRef<HTMLInputElement>(null)
  const cancelRef = React.useRef<HTMLButtonElement>(null)
  const restoreFocus = React.useRef(returnFocus ?? null)
  React.useLayoutEffect(() => {
    if (open) restoreFocus.current = returnFocus ?? null
  }, [open, returnFocus])
  React.useLayoutEffect(() => {
    // Disabling the focused action can otherwise send focus back to body.
    if (open && props.pending)
      contentRef.current?.focus({ preventScroll: true })
  }, [open, props.pending])

  return (
    <Alert.Root
      open={open}
      onOpenChange={(next, details) => {
        if (props.pending) {
          details.event.preventDefault()
          details.cancel()
        } else {
          onOpenChange(next)
        }
      }}
    >
      <Alert.Portal container={portalContainer}>
        <Alert.Backdrop
          forceRender
          data-theme={theme}
          className={cn(dialogOverlayClass, 'z-50')}
        />
        <Alert.Popup
          ref={contentRef}
          data-theme={theme}
          aria-busy={props.pending || undefined}
          className={cn(
            'fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col overflow-y-auto rounded-radius-xl border border-line bg-overlay wrap-anywhere text-fg shadow-elevation-high outline-hidden',
            dialogPanelMotionClass,
            props.className,
          )}
          initialFocus={() =>
            props.pending
              ? contentRef.current
              : props.confirmationText
                ? fieldRef.current
                : cancelRef.current
          }
          finalFocus={restoreFocus}
        >
          <LeavingContent open={open} popup={contentRef}>
            <ConfirmDialogBody
              key={props.confirmationText}
              {...props}
              cancelRef={cancelRef}
              fieldRef={fieldRef}
            />
          </LeavingContent>
        </Alert.Popup>
      </Alert.Portal>
    </Alert.Root>
  )
}

const ConfirmDialogBody = ({
  title,
  description,
  children,
  confirmLabel,
  cancelLabel,
  onConfirm,
  variant = 'default',
  pending = false,
  confirmDisabled = false,
  confirmationText,
  icon,
  cancelRef,
  fieldRef,
}: Omit<ConfirmDialogProps, 'open' | 'onOpenChange' | 'returnFocus'> & {
  cancelRef: React.RefObject<HTMLButtonElement | null>
  fieldRef: React.RefObject<HTMLInputElement | null>
}) => {
  const { t } = useTranslation()
  const inputId = React.useId()
  const [typed, setTyped] = React.useState('')
  const needsTyping = Boolean(confirmationText)
  const matches = !needsTyping || typed === confirmationText
  const confirm = () => {
    if (!matches || pending || confirmDisabled) return
    onConfirm()
  }

  return (
    <>
      <div className="flex gap-space-base px-space-lg pt-space-lg">
        {icon ? (
          <span
            aria-hidden="true"
            className={cn(
              'flex size-[var(--control-height)] shrink-0 items-center justify-center rounded-radius-md [&_svg:not([class*=size-])]:size-icon-sm',
              variant === 'destructive'
                ? 'bg-danger-soft text-danger-fg'
                : 'bg-accent-soft text-accent-fg',
            )}
          >
            {icon}
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          <Alert.Title className="text-lg leading-7 font-semibold text-fg">
            {title}
          </Alert.Title>
          {description ? (
            <Alert.Description
              render={<div />}
              className="mt-space-xs text-sm text-fg-muted"
            >
              {description}
            </Alert.Description>
          ) : null}
        </div>
      </div>
      {children ? (
        <div className="px-space-lg pt-space-md text-sm">{children}</div>
      ) : null}
      {needsTyping ? (
        <form
          className="space-y-space-xs px-space-lg pt-space-md"
          onSubmit={(event) => {
            event.preventDefault()
            event.stopPropagation()
            confirm()
          }}
        >
          <Label
            htmlFor={inputId}
            className="block text-sm font-medium text-fg"
          >
            {t('common.confirmDialog.typeToConfirm', {
              text: confirmationText,
            })}
          </Label>
          <Input
            ref={fieldRef}
            id={inputId}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            disabled={pending}
            autoComplete="off"
            spellCheck={false}
            helpText={
              matches ? undefined : t('common.confirmDialog.typeToConfirmHint')
            }
          />
        </form>
      ) : null}
      <div className="mt-space-lg flex items-center justify-end gap-space-sm border-t border-line px-space-lg py-space-base">
        <Alert.Close
          ref={cancelRef}
          disabled={pending}
          render={<Button type="button" variant="outline" />}
        >
          {cancelLabel ?? t('common.cancel')}
        </Alert.Close>
        <Button
          type="button"
          variant={variant === 'destructive' ? 'destructive' : 'default'}
          loading={pending}
          disabled={!matches || confirmDisabled}
          onClick={confirm}
        >
          {confirmLabel ?? t('common.confirm')}
        </Button>
      </div>
    </>
  )
}
