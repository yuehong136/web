import { Button } from '@/components/ui/button'
import { useTranslation } from 'react-i18next'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { isRetiredWorkflowInputType } from '../utils/workflow-input-types'
import { ShareInputField } from './share-input-field'
import type {
  ShareFormValue,
  ShareFormValues,
  getShareInputEntries,
} from './utils'

type ShareInputEntry = ReturnType<typeof getShareInputEntries>[number]

interface ShareParameterDialogProps {
  open: boolean
  title?: string
  description?: string
  entries: ShareInputEntry[]
  values: ShareFormValues
  error?: string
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
  error,
  theme,
  disabled,
  onOpenChange,
  onChange,
  onUpload,
  onSubmit,
}: ShareParameterDialogProps) {
  const { t } = useTranslation()
  const hasRetiredInput = entries.some(({ field }) =>
    isRetiredWorkflowInputType(field.type),
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl" theme={theme} className="overflow-hidden">
        <DialogHeader>
          <DialogTitle>
            {title ?? t('agent.share.parameters', 'Run parameters')}
          </DialogTitle>
          <DialogDescription
            className={hasRetiredInput ? 'text-danger-fg' : undefined}
          >
            {hasRetiredInput
              ? t('flow.retiredInputRunHint')
              : (description ??
                t(
                  'agent.share.parameterDialogDescription',
                  'Fill Begin inputs to continue.',
                ))}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[64vh] space-y-space-md overflow-auto px-space-lg pb-space-lg">
          {entries.map(({ key, field }) => (
            <ShareInputField
              key={key}
              fieldKey={key}
              field={field}
              value={values[key]}
              disabled={disabled}
              onChange={onChange}
              onUpload={onUpload}
            />
          ))}

          {error ? (
            <div className="rounded-radius-md border border-danger-line bg-danger-soft p-space-sm text-sm text-danger-fg">
              {error}
            </div>
          ) : null}

          <div className="flex justify-end gap-space-sm">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={disabled}
            >
              {t('common.cancel', '取消')}
            </Button>
            <Button onClick={onSubmit} disabled={disabled || hasRetiredInput}>
              {t('common.confirm', '确认')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
