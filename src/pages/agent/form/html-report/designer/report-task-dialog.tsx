import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  ModalRoot,
  ModalContent,
  ModalTitle,
  ModalDescription,
} from '@/components/ui/modal-primitives'
import { Button } from '@/components/ui/button'

/** A separate focus scope keeps previews and trial runs above the open editor. */
export function ReportPreviewDialog({
  title,
  children,
  onClose,
}: {
  title: string
  children: ReactNode
  onClose: () => void
}) {
  return (
    <ModalRoot
      open
      disablePointerDismissal
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <ModalContent className="h-dvh max-h-dvh w-screen max-w-none overflow-hidden rounded-none border-0">
        <ModalTitle className="sr-only">{title}</ModalTitle>
        {children}
      </ModalContent>
    </ModalRoot>
  )
}

export function ReportTaskDialog({
  title,
  description,
  busy,
  onClose,
  children,
  sourceRef,
}: {
  title: string
  description: string
  busy: boolean
  onClose: () => void
  children: ReactNode
  sourceRef: RefObject<HTMLTextAreaElement | null>
}) {
  const { t } = useTranslation()
  const popup = useRef<HTMLDivElement>(null)
  // The primary action becomes disabled while working. Keep keyboard users
  // near the explicit Cancel action instead of losing focus to the document.
  useLayoutEffect(() => {
    if (busy) popup.current?.focus({ preventScroll: true })
  }, [busy])

  return (
    <ModalRoot
      open
      disablePointerDismissal={busy}
      onOpenChange={(next, details) => {
        if (busy) {
          details.event.preventDefault()
          details.cancel()
        } else if (!next) onClose()
      }}
    >
      <ModalContent
        ref={popup}
        initialFocus={sourceRef}
        className="flex max-w-3xl flex-col overflow-hidden bg-surface"
      >
        <div className="shrink-0 px-space-lg pt-space-lg pb-space-sm">
          <div className="flex items-start justify-between gap-space-sm">
            <ModalTitle className="text-base font-semibold text-fg">
              {title}
            </ModalTitle>
            <Button
              type="button"
              onClick={onClose}
              disabled={busy}
              variant="ghost"
              size="icon-sm"
              aria-label={t('common.close')}
            >
              <X aria-hidden className="size-icon-sm" />
            </Button>
          </div>
          <ModalDescription className="mt-space-2xs text-sm text-fg-muted">
            {description}
          </ModalDescription>
        </div>
        {children}
      </ModalContent>
    </ModalRoot>
  )
}
