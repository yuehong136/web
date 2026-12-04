import { useTranslation } from 'react-i18next'
import {
  GATEWAY_QUOTA_UNITS,
  GATEWAY_QUOTA_WINDOWS,
  type GatewayQuotaUnit,
} from '@/api/model-gateway'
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

/** The inputs of one unit: its legend, the part of an input's id, and how its amounts are typed. */
const QUOTA_UNITS: Record<
  GatewayQuotaUnit,
  { legend: string; id: string; inputMode: 'numeric' | 'decimal' }
> = {
  tokens: {
    legend: `${PREFIX}.keyForm.quotaTokens`,
    id: 'quota',
    inputMode: 'numeric',
  },
  usd: {
    legend: `${PREFIX}.keyForm.quotaBudget`,
    id: 'budget',
    inputMode: 'decimal',
  },
}

/**
 * For each window an allowance of tokens and one of dollars; an empty amount
 * means no quota of that kind for the window.
 */
export const QuotaFields = ({
  idPrefix,
  value,
  disabled,
  onChange,
}: QuotaFieldsProps) => {
  const { t } = useTranslation()
  return (
    <>
      {GATEWAY_QUOTA_UNITS.map((unit) => (
        <fieldset key={unit} className="space-y-space-xs">
          <legend className="text-sm font-medium text-fg">
            {t(QUOTA_UNITS[unit].legend)}
          </legend>
          <div className="grid grid-cols-2 gap-space-md sm:grid-cols-4">
            {GATEWAY_QUOTA_WINDOWS.map((window) => {
              const id = `${idPrefix}-${QUOTA_UNITS[unit].id}-${window}`
              return (
                <div key={window} className="space-y-space-xs">
                  <Label htmlFor={id}>
                    {t(`${PREFIX}.quota.window.${window}`)}
                  </Label>
                  <Input
                    id={id}
                    inputMode={QUOTA_UNITS[unit].inputMode}
                    value={value[window][unit]}
                    disabled={disabled}
                    placeholder={t(`${PREFIX}.quota.tokensPlaceholder`)}
                    onChange={(event) =>
                      onChange({
                        ...value,
                        [window]: {
                          ...value[window],
                          [unit]: event.target.value,
                        },
                      })
                    }
                  />
                </div>
              )
            })}
          </div>
        </fieldset>
      ))}
    </>
  )
}
