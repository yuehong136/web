import { useTranslation } from 'react-i18next'
import { GATEWAY_QUOTA_WINDOWS } from '@/api/model-gateway'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { LimitDraft, QuotaDraft } from '../form-model'
import { PREFIX } from '../utils'

interface LimitFieldsProps {
  idPrefix: string
  value: LimitDraft
  disabled?: boolean
  onChange: (next: LimitDraft) => void
}

const FIELDS = [
  ['rpm', `${PREFIX}.limits.rpm`],
  ['tpm', `${PREFIX}.limits.tpm`],
  ['parallel', `${PREFIX}.limits.parallel`],
] as const

/** Requests per minute, tokens per minute and concurrency; empty is unlimited. */
export const LimitFields = ({
  idPrefix,
  value,
  disabled,
  onChange,
}: LimitFieldsProps) => {
  const { t } = useTranslation()
  return (
    <div className="grid gap-space-md sm:grid-cols-3">
      {FIELDS.map(([field, labelKey]) => (
        <div key={field} className="space-y-space-xs">
          <Label htmlFor={`${idPrefix}-${field}`}>{t(labelKey)}</Label>
          <Input
            id={`${idPrefix}-${field}`}
            inputMode="numeric"
            value={value[field]}
            disabled={disabled}
            placeholder={t(`${PREFIX}.limits.unlimited`)}
            onChange={(event) =>
              onChange({ ...value, [field]: event.target.value })
            }
          />
        </div>
      ))}
    </div>
  )
}

interface QuotaFieldsProps {
  idPrefix: string
  value: QuotaDraft
  disabled?: boolean
  onChange: (next: QuotaDraft) => void
}

/** A token budget for each window; an empty amount means no quota for it. */
export const QuotaFields = ({
  idPrefix,
  value,
  disabled,
  onChange,
}: QuotaFieldsProps) => {
  const { t } = useTranslation()
  return (
    <fieldset className="space-y-space-xs">
      <legend className="text-sm font-medium text-fg">
        {t(`${PREFIX}.keyForm.quotaTokens`)}
      </legend>
      <div className="grid grid-cols-2 gap-space-md sm:grid-cols-4">
        {GATEWAY_QUOTA_WINDOWS.map((window) => (
          <div key={window} className="space-y-space-xs">
            <Label htmlFor={`${idPrefix}-quota-${window}`}>
              {t(`${PREFIX}.quota.window.${window}`)}
            </Label>
            <Input
              id={`${idPrefix}-quota-${window}`}
              inputMode="numeric"
              value={value[window]}
              disabled={disabled}
              placeholder={t(`${PREFIX}.quota.tokensPlaceholder`)}
              onChange={(event) =>
                onChange({ ...value, [window]: event.target.value })
              }
            />
          </div>
        ))}
      </div>
    </fieldset>
  )
}
