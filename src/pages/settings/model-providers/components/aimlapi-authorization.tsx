import { ArrowUpRight, KeyRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useAimlapiAuthorization } from './use-aimlapi-authorization'

export function AimlapiAuthorization({
  onKey,
}: {
  onKey: (key: string) => void
}) {
  const { t, i18n } = useTranslation()
  const { state, start, check, cancel } = useAimlapiAuthorization(onKey)
  const waiting = state.step === 'waiting'
  return (
    <div className="flex min-w-0 flex-col gap-space-sm rounded-radius-lg border border-line-subtle bg-sunken p-space-sm">
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <span className="inline-flex items-center gap-space-xs text-sm font-medium text-fg">
          <KeyRound aria-hidden className="size-icon-sm text-accent-fg" />
          {t('settings.models.aimlapi.name')}
        </span>
        {state.step === 'disabled' ? null : waiting ? (
          <a
            className="inline-flex min-h-9 items-center gap-space-2xs rounded-radius-sm text-sm text-accent-fg hover:underline focus-visible:ring-2 focus-visible:ring-line-focus"
            href={state.grant.verification_uri}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('settings.models.aimlapi.open')}
            <ArrowUpRight aria-hidden className="size-icon-sm" />
          </a>
        ) : (
          <Button
            variant="outline"
            type="button"
            size="sm"
            loading={state.step === 'starting'}
            onClick={() => void start()}
          >
            {t('settings.models.aimlapi.connect')}
          </Button>
        )}
      </div>
      <p className="text-sm text-fg-muted" aria-live="polite">
        {waiting
          ? t(
              state.blocked
                ? 'settings.models.aimlapi.blocked'
                : 'settings.models.aimlapi.waiting',
              {
                amount: new Intl.NumberFormat(i18n.language, {
                  style: 'currency',
                  currency: 'USD',
                }).format(state.grant.requested_usd_limit_minor / 100),
              },
            )
          : t('settings.models.aimlapi.' + state.step)}
      </p>
      {(waiting || state.step === 'starting') && (
        <div className="flex flex-wrap items-center gap-space-xs">
          {waiting && (
            <Button
              variant="outline"
              type="button"
              size="sm"
              loading={state.checking}
              onClick={check}
            >
              {t('settings.models.aimlapi.check')}
            </Button>
          )}
          <Button type="button" variant="ghost" size="sm" onClick={cancel}>
            {t('settings.models.aimlapi.stop')}
          </Button>
        </div>
      )}
    </div>
  )
}
