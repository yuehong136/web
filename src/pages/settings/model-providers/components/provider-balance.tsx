import { useTranslation } from 'react-i18next'
import type { ModelInstance } from '@/api/llm-provider-types'
import type { ProviderBalance as Balance } from '@/api/llm-providers'
import { useProviderInstanceBalance } from '@/hooks/use-model-provider-request'
import { getCurrentLanguage } from '@/locales/i18n'
import { ProviderDisclosure, ProviderResult } from './provider-disclosure'

function Amount({
  label,
  value,
  unit,
}: {
  label: string
  value?: number
  unit?: string
}) {
  if (value === undefined) return null
  const amount = new Intl.NumberFormat(getCurrentLanguage(), {
    maximumSignificantDigits: 16,
  }).format(value)
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-space-sm">
      <dt className="text-fg-muted">{label}</dt>
      <dd className="font-medium break-all text-fg tabular-nums">
        {amount}
        {unit && ` ${unit}`}
      </dd>
    </div>
  )
}

function BalanceDetails({ data }: { data: Balance }) {
  const { t } = useTranslation()
  if ('credit' in data)
    return (
      <dl>
        <Amount
          label={t('settings.models.providerBalance.credits')}
          value={data.credit}
        />
      </dl>
    )
  if ('total_quota' in data)
    return (
      <dl>
        <Amount
          label={t('settings.models.providerBalance.totalQuota')}
          value={data.total_quota}
        />
        <Amount
          label={t('settings.models.providerBalance.usedQuota')}
          value={data.total_used_quota}
        />
        <Amount
          label={t('settings.models.providerBalance.requests')}
          value={data.request_count}
        />
      </dl>
    )
  const balances = data.balance_infos ?? [
    { currency: data.currency, total_balance: data.balance },
  ]
  return (
    <>
      {balances.map(
        ({ currency, total_balance, granted_balance, topped_up_balance }) => (
          <dl key={currency}>
            <Amount
              label={t('settings.models.providerBalance.balance')}
              value={total_balance}
              unit={currency}
            />
            <Amount
              label={t('settings.models.providerBalance.granted')}
              value={granted_balance}
              unit={currency}
            />
            <Amount
              label={t('settings.models.providerBalance.paid')}
              value={topped_up_balance}
              unit={currency}
            />
          </dl>
        ),
      )}
      {data.is_available === false && (
        <p className="text-danger-fg">
          {t('settings.models.providerBalance.insufficient')}
        </p>
      )}
    </>
  )
}

function BalanceResult({ instance }: { instance: ModelInstance }) {
  const balance = useProviderInstanceBalance(
    instance.provider_name,
    instance.id,
  )
  return (
    <ProviderResult query={balance} section="providerBalance">
      {(data) => (
        <div aria-live="polite">
          <BalanceDetails data={data} />
        </div>
      )}
    </ProviderResult>
  )
}

export function ProviderBalance({ instance }: { instance: ModelInstance }) {
  const { t } = useTranslation()
  return (
    <ProviderDisclosure title={t('settings.models.providerBalance.title')}>
      <BalanceResult instance={instance} />
    </ProviderDisclosure>
  )
}
