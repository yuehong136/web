import { useId, useLayoutEffect, useRef, useState } from 'react'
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
} from '@/components/ui/dialog'
import { isRetiredWorkflowInputType } from '../utils/workflow-input-types'
import { ShareInputField } from './share-input-field'
import {
  isInvalidShareInput,
  type ShareFormValue,
  type ShareFormValues,
  type getShareInputEntries,
} from './utils'

type ShareInputEntry = ReturnType<typeof getShareInputEntries>[number]

interface ShareParameterDialogProps {
  open: boolean
  title?: string
  description?: string
  entries: ShareInputEntry[]
  values: ShareFormValues
  confirmLabel: string
  theme?: string | null
  disabled?: boolean
  onOpenChange: (open: boolean) => void
  onChange: (key: string, value: ShareFormValue) => void
  onUpload: (key: string, files: FileList) => Promise<void>
  onSubmit: () => void
}

export function ShareParameterDialog({
  open,
  title,
  description,
  entries,
  values,
  confirmLabel,
  theme,
  disabled,
  onOpenChange,
  onChange,
  onUpload,
  onSubmit,
}: ShareParameterDialogProps) {
  const { t } = useTranslation()
  const alertId = useId()
  const fields = useRef<HTMLDivElement>(null)
  const [invalid, setInvalid] = useState<ShareInputEntry>()
  const missing =
    invalid && isInvalidShareInput(invalid.field, values[invalid.key])
      ? invalid
      : undefined
  const hasRetiredInput = entries.some(({ field }) =>
    isRetiredWorkflowInputType(field.type),
  )
  const changeOpen = (next: boolean) => {
    if (!next) setInvalid(undefined)
    onOpenChange(next)
  }
  const confirm = () => {
    const first = entries.find(({ key, field }) =>
      isInvalidShareInput(field, values[key]),
    )
    // Each attempt returns focus to the field, including repeated submits.
    setInvalid(first && { ...first })
    if (!first) onSubmit()
  }
  useLayoutEffect(() => {
    if (open && missing) {
      fields.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus()
    }
  }, [open, missing])

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent
        modal
        size="xl"
        theme={theme}
        className="max-h-[calc(100dvh-2rem)] overflow-hidden"
      >
        <DialogBody className="px-0 pb-space-md">
          <DialogHeader>
            <DialogTitle>{title ?? t('agent.share.parameters')}</DialogTitle>
            <DialogDescription
              className={hasRetiredInput ? 'text-danger-fg' : undefined}
            >
              {hasRetiredInput
                ? t('flow.retiredInputRunHint')
                : (description ?? t('agent.share.parameterDialogDescription'))}
            </DialogDescription>
          </DialogHeader>
          <div ref={fields} className="space-y-space-md px-space-lg">
            {entries.map(({ key, field }) => (
              <ShareInputField
                key={key}
                fieldKey={key}
                field={field}
                value={values[key]}
                disabled={disabled}
                errorId={missing?.key === key ? alertId : undefined}
                onChange={onChange}
                onUpload={onUpload}
              />
            ))}
          </div>
        </DialogBody>
        <DialogFooter className="flex-col items-stretch">
          {missing && (
            <p
              id={alertId}
              role="alert"
              className="max-h-[20dvh] overflow-y-auto text-sm wrap-anywhere text-danger-fg"
            >
              {missing.field.type === 'object'
                ? t('flow.jsonInputError')
                : t('agent.share.requiredInput', {
                    name: missing.field.label || missing.key,
                  })}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-space-sm">
            <Button
              type="button"
              variant="outline"
              onClick={() => changeOpen(false)}
              disabled={disabled}
            >
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              onClick={confirm}
              disabled={disabled || hasRetiredInput}
            >
              {confirmLabel}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
