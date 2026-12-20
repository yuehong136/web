import type { ReactNode, RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectItem,
  SelectValue,
} from '@/components/ui/select'
import {
  ModalContent,
  ModalRoot,
  ModalTitle,
  ModalDescription,
} from '@/components/ui/modal-primitives'
import { type SeriesField } from '@/pages/images/series-sheet'
import { ns } from '@/pages/images/work-feedback'

export function useFieldName(fields: SeriesField[]) {
  const { t } = useTranslation()
  return (field: SeriesField) => {
    const label = t(ns + 'template.role.' + field.role)
    const same = fields.filter((f) => f.role === field.role)
    return same.length > 1 ? label + ' ' + (same.indexOf(field) + 1) : label
  }
}
export function SeriesSelect({
  title,
  value,
  options,
  choose,
  disabled,
}: {
  title: string
  value: string
  options: { value: string; label: ReactNode }[]
  choose: (value: string) => void
  disabled?: boolean
}) {
  return (
    <Select value={value} disabled={disabled} onValueChange={choose}>
      <SelectTrigger aria-label={title} className="min-w-0 text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
export function SeriesIcon({
  label,
  children,
  action,
  disabled,
  active,
}: {
  label: string
  children: ReactNode
  action: () => void
  disabled?: boolean
  active?: boolean
}) {
  return (
    <Button
      type="button"
      variant={active ? 'secondary' : 'ghost'}
      size="icon-sm"
      aria-label={label}
      title={label}
      aria-pressed={active}
      onClick={action}
      disabled={disabled}
    >
      {children}
    </Button>
  )
}
export function SeriesDialog({
  title,
  hint,
  children,
  close,
  footer,
  initialFocus,
  pending,
}: {
  title: string
  hint: string
  children: ReactNode
  close: () => void
  footer?: ReactNode
  initialFocus?: RefObject<HTMLElement | null>
  pending?: boolean
}) {
  const { t } = useTranslation()
  return (
    <ModalRoot
      open
      onOpenChange={(open, e) => {
        if (!open) {
          if (pending) e.cancel()
          else close()
        }
      }}
    >
      <ModalContent
        initialFocus={initialFocus}
        className="template-dialog flex max-w-2xl flex-col overflow-hidden"
      >
        <header className="template-header">
          <div className="min-w-0">
            <ModalTitle className="font-semibold">{title}</ModalTitle>
            <ModalDescription className="mt-space-xs text-xs text-fg-muted">
              {hint}
            </ModalDescription>
          </div>
          <SeriesIcon
            label={t('common.close')}
            action={close}
            disabled={pending}
          >
            <X />
          </SeriesIcon>
        </header>
        <div className="template-body">{children}</div>
        {footer && <footer className="template-footer">{footer}</footer>}
      </ModalContent>
    </ModalRoot>
  )
}
