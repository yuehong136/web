import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  type DialogContentProps,
} from '@/components/ui/dialog'

const PROBLEM =
  '[aria-invalid="true"]:enabled, [data-invalid="true"], [data-slot="create-error"]'
const CONTROL = 'button:enabled, input:enabled:not([type="file"])'
/** What replaces a file; the control before it would take the file away. */
const CHOOSE_FILE = '[data-slot="dropzone"] > :not([inert]) button:enabled'

export interface CreateDialogProps {
  open?: boolean
  /** Asked for by Escape, the scrim, the cross and Cancel; not while pending. */
  onClose: () => void
  title: string
  description?: string
  size?: DialogContentProps['size']
  modal?: boolean
  pending?: boolean
  /** Left out once there is nothing more to submit. */
  submitLabel?: string
  /** For a step that cannot be submitted, not for one with gaps in it. */
  submitDisabled?: boolean
  /**
   * Checks the fields and sends them. A field that is not right says so with
   * `aria-invalid` (or `data-invalid` around a group), and gets the focus.
   */
  onSubmit: () => void
  /** What went wrong, when no single field is to blame. */
  error?: ReactNode
  /** Where typing starts, when that is not the first control. */
  initialFocus?: RefObject<HTMLElement | null>
  /** Instead of "Cancel", when there is nothing left to cancel. */
  cancelLabel?: string
  children: ReactNode
}

/**
 * The one shell for making something new or bringing it in: a form in a
 * dialog. Enter submits from any field, the first problem gets the focus,
 * and what was filled in survives a failure.
 */
export function CreateDialog({
  open = true,
  onClose,
  title,
  description,
  size = 'md',
  modal,
  pending = false,
  submitLabel,
  submitDisabled = false,
  onSubmit,
  error,
  initialFocus,
  cancelLabel,
  children,
}: CreateDialogProps) {
  const { t } = useTranslation()
  const form = useRef<HTMLFormElement>(null)
  const [attempt, setAttempt] = useState(0)
  const close = () => {
    if (!pending) onClose()
  }

  // The dialog has put the focus on its first control by now. On a touch
  // screen it stays off the field, whose keyboard would cover the dialog.
  useLayoutEffect(() => {
    if (open && !window.matchMedia?.('(pointer: coarse)')?.matches)
      initialFocus?.current?.focus({ preventScroll: true })
  }, [initialFocus, open])

  const showProblem = useEffectEvent(() => {
    const problem = form.current?.querySelector<HTMLElement>(PROBLEM)
    if (!problem) return
    const target = problem.hasAttribute('data-invalid')
      ? (problem.querySelector<HTMLElement>(CHOOSE_FILE) ??
        problem.querySelector<HTMLElement>(CONTROL))
      : problem
    target?.focus()
  })
  // After an attempt that was refused here, or that came back refused.
  useEffect(() => {
    if (attempt && !pending) showProblem()
  }, [attempt, pending])

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) close()
      }}
    >
      <DialogContent size={size} modal={modal}>
        <form
          ref={form}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            // A dialog opened from a field is inside this form for React.
            if (event.target !== event.currentTarget) return
            if (pending || submitDisabled) return
            setAttempt((count) => count + 1)
            onSubmit()
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? (
              <DialogDescription>{description}</DialogDescription>
            ) : null}
          </DialogHeader>
          <DialogBody className="pt-space-2xs">
            <fieldset
              disabled={pending}
              className="flex min-w-0 flex-col gap-space-lg"
            >
              {children}
              {error ? (
                <div
                  role="alert"
                  tabIndex={-1}
                  data-slot="create-error"
                  className="rounded-radius-lg border border-danger-line bg-danger-soft px-space-base py-space-sm text-sm text-danger-fg outline-hidden"
                >
                  {error}
                </div>
              ) : null}
            </fieldset>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={close}
            >
              {cancelLabel ?? t('common.cancel')}
            </Button>
            {submitLabel ? (
              <Button type="submit" loading={pending} disabled={submitDisabled}>
                {submitLabel}
              </Button>
            ) : null}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
