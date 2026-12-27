import type { InstanceModelInput } from '@/api/llm-provider-types'
import { useTranslation } from 'react-i18next'
import type { ProbeResult } from '@/api/provider-verification'

function ProbeList({ results }: { results: ProbeResult[] }) {
  const { t } = useTranslation()
  return (
    <ul className="max-h-48 overflow-y-auto text-sm" aria-live="polite">
      {results.map((row) => (
        <li
          key={row.model_name}
          className="flex flex-wrap justify-between gap-space-xs py-space-xs"
        >
          <bdi className="min-w-0 break-all">{row.model_name}</bdi>
          <span className={row.verified ? 'text-success-fg' : 'text-danger-fg'}>
            {row.verified
              ? t('settings.models.instances.probePassed')
              : t(
                  `settings.models.connection.probe.${row.attempted ? row.reason : 'skipped'}`,
                )}
          </span>
        </li>
      ))}
    </ul>
  )
}

export function VerificationResults({
  selected,
  checks,
  verified,
  failure,
}: {
  selected: Pick<InstanceModelInput, 'model_types'>[]
  checks?: ProbeResult[]
  verified: boolean
  failure?: 'verify' | 'save' | 'timeout'
}) {
  const { t } = useTranslation()
  const mixed = verified && checks?.some((row) => !row.verified)
  return (
    <>
      {selected.some((row) => row.model_types[0] === 'image_generation') && (
        <p className="text-sm text-fg-muted">
          {t('settings.models.connection.imageProbe')}
        </p>
      )}
      {selected.some((row) => row.model_types[0] === 'video_generation') && (
        <p className="text-sm text-fg-muted">
          {t('settings.models.connection.videoProbe')}
        </p>
      )}
      {selected.length > 1 && (
        <p className="text-xs text-fg-muted">
          {t('settings.models.connection.probe.scope')}
        </p>
      )}
      {verified && (selected.length <= 1 || checks) && (
        <output className="block text-sm">
          <span className={mixed ? 'text-fg' : 'text-success-fg'}>
            {t(
              mixed
                ? 'settings.models.connection.probe.partial'
                : 'settings.models.connection.valid',
            )}
          </span>
          {selected.length <= 1 && (
            <span className="mt-space-xs block text-xs text-fg-muted">
              {t('settings.models.connection.scope')}
            </span>
          )}
        </output>
      )}
      {failure && (
        <p role="alert" className="text-sm text-danger-fg">
          {t(
            failure === 'timeout'
              ? 'settings.models.connection.probe.timeout'
              : failure === 'verify'
                ? 'settings.models.connection.invalid'
                : 'settings.models.connection.saveFailed',
          )}
        </p>
      )}
      {checks?.length ? <ProbeList results={checks} /> : null}
    </>
  )
}
