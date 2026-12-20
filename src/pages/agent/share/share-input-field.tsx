import { useId } from 'react'
import { Badge, badgeLook } from '@/components/ui/badge'
import { Input, NativeCheckbox, NativeSelect } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useTranslation } from 'react-i18next'
import { BeginQueryType } from '../constant'
import { isRetiredWorkflowInputType } from '../utils/workflow-input-types'
import { isRequiredShareInput, type ShareFormValue } from './utils'
import type {
  AgentCanvasUploadResult,
  AgentShareInputField,
} from '@/types/agent'

interface ShareInputFieldProps {
  fieldKey: string
  field: AgentShareInputField
  value: ShareFormValue
  disabled?: boolean
  errorId?: string
  onChange: (key: string, value: ShareFormValue) => void
  onUpload: (key: string, files: FileList) => Promise<void>
}

const asFileList = (value: ShareFormValue): AgentCanvasUploadResult[] => {
  return Array.isArray(value) ? (value as AgentCanvasUploadResult[]) : []
}

export function ShareInputField({
  fieldKey,
  field,
  value,
  disabled,
  errorId,
  onChange,
  onUpload,
}: ShareInputFieldProps) {
  const { t } = useTranslation()
  const id = useId()
  const label = field.label || field.name || fieldKey
  if (isRetiredWorkflowInputType(field.type)) {
    return (
      <div className="space-y-space-xs rounded-radius-lg border border-line bg-sunken/50 p-space-base">
        <p className="text-sm font-medium text-fg">{label}</p>
        <p className="text-sm text-fg-muted">{t('flow.retiredInputType')}</p>
      </div>
    )
  }

  const required = isRequiredShareInput(field)
  const json = field.type === BeginQueryType.Object
  const description =
    typeof field.description === 'string' ? field.description.trim() : ''
  const control = {
    id,
    'aria-required':
      (field.type !== BeginQueryType.Boolean && required) || undefined,
    'aria-invalid': errorId ? true : undefined,
    'aria-describedby':
      [description && `${id}-description`, errorId].filter(Boolean).join(' ') ||
      undefined,
    disabled,
  }
  const selected = String(value ?? '')
  const options = Array.isArray(field.options)
    ? [...new Set(field.options.map(String))]
    : []
  const fileList = asFileList(value)

  return (
    <div className="space-y-space-sm rounded-radius-lg border border-line bg-sunken/50 p-space-base">
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <div>
          <Label
            htmlFor={id}
            className="text-sm font-medium [overflow-wrap:anywhere] text-fg"
          >
            {label}
          </Label>
          {description && (
            <p
              id={`${id}-description`}
              className="mt-space-xs text-xs [overflow-wrap:anywhere] text-fg-muted"
            >
              {description}
            </p>
          )}
        </div>
        <Badge {...badgeLook(required ? 'warning' : 'secondary')}>
          {required
            ? t('agent.share.required', 'Required')
            : t('agent.share.optional', 'Optional')}
        </Badge>
      </div>

      {json || field.type === BeginQueryType.Paragraph ? (
        <Textarea
          value={typeof value === 'string' ? value : ''}
          rows={4}
          {...control}
          onChange={(event) => onChange(fieldKey, event.target.value)}
          className={json ? 'font-mono' : undefined}
          spellCheck={json ? false : undefined}
          placeholder={
            json ? '{}' : t('agent.share.inputTextPlaceholder', 'Enter text')
          }
        />
      ) : field.type === BeginQueryType.Options ? (
        <NativeSelect
          {...control}
          value={selected}
          onChange={(event) => onChange(fieldKey, event.currentTarget.value)}
        >
          <option value="" disabled={required}>
            {t('agent.share.selectPlaceholder', 'Select an option')}
          </option>
          {selected && !options.includes(selected) && (
            <option disabled value={selected}>
              {selected}
            </option>
          )}
          {options.filter(Boolean).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </NativeSelect>
      ) : field.type === BeginQueryType.Boolean ? (
        <Label
          htmlFor={id}
          className="flex items-center gap-space-sm text-sm text-fg"
        >
          <NativeCheckbox
            {...control}
            checked={value === true}
            onChange={(event) =>
              onChange(fieldKey, event.currentTarget.checked)
            }
          />
          {t('agent.share.enable', 'Enable')}
        </Label>
      ) : field.type === BeginQueryType.File ? (
        <div className="space-y-space-sm">
          <Input
            type="file"
            {...control}
            multiple
            onChange={(event) => {
              if (event.target.files?.length) {
                void onUpload(fieldKey, event.target.files)
              }
              event.target.value = ''
            }}
          />
          {fileList.length ? (
            <div className="flex flex-wrap gap-space-xs">
              {fileList.map((file) => (
                <Badge key={file.id || file.name} variant="outline">
                  {file.name || file.filename || file.id}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-xs text-fg-muted">
              {t('agent.share.waitingUpload', 'Waiting for uploaded files')}
            </p>
          )}
        </div>
      ) : (
        <Input
          type={field.type === BeginQueryType.Integer ? 'number' : 'text'}
          value={
            typeof value === 'string' || typeof value === 'number' ? value : ''
          }
          {...control}
          onChange={(event) =>
            onChange(
              fieldKey,
              field.type === BeginQueryType.Integer && event.target.value !== ''
                ? event.target.valueAsNumber
                : event.target.value,
            )
          }
          placeholder={t(
            'agent.share.inputContentPlaceholder',
            'Enter content',
          )}
        />
      )}
    </div>
  )
}
