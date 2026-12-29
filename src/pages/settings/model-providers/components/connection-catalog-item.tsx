import { useTranslation } from 'react-i18next'
import type { TenantModel } from '@/api/llm-provider-types'
import { ModelCapabilities } from '@/components/models/model-capabilities'
import { getCurrentLanguage } from '@/locales/i18n'
import type { ModelRow } from './connection-catalog'

export function CatalogItem({
  row,
  compare,
  edited,
}: {
  row: ModelRow
  compare: boolean
  edited?: boolean
}) {
  const { t } = useTranslation()
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-space-xs">
      <div className="flex flex-wrap items-center gap-space-xs">
        <span className="min-w-0 flex-1 basis-44 font-medium break-all">
          {row.name}
        </span>
        {edited && (
          <span className="rounded-radius-md bg-accent-soft px-space-xs text-xs text-accent-fg">
            {t('settings.models.sync.edited')}
          </span>
        )}
        {row.candidate && (
          <span className="text-xs text-fg-muted">
            {t(`settings.models.sync.${row.candidate.source}`)}
          </span>
        )}
        {row.saved?.status === 'inactive' && (
          <span className="text-xs text-fg-muted">
            {t('settings.models.health.off')}
          </span>
        )}
      </div>
      {row.candidate && row.candidate.display_name !== row.name && (
        <span className="text-xs break-all text-fg-muted">
          {row.candidate.display_name}
        </span>
      )}
      {row.saved && (
        <ModelFacts
          item={row.saved}
          label={compare ? t('settings.models.sync.saved') : undefined}
        />
      )}
      {row.candidate && (!row.saved || compare) && (
        <ModelFacts
          item={row.candidate}
          label={row.saved ? t('settings.models.sync.proposed') : undefined}
        />
      )}
    </div>
  )
}
function ModelFacts({
  item,
  label,
}: {
  item: Pick<TenantModel, 'model_types' | 'is_tools' | 'max_tokens'>
  label?: string
}) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-wrap items-center gap-space-sm text-xs text-fg-muted">
      {label && <span>{label}</span>}
      <ModelCapabilities types={item.model_types} tools={item.is_tools} />
      {(item.max_tokens > 0 || label) && (
        <span>
          {t('settings.models.sync.context', {
            total: item.max_tokens
              ? item.max_tokens.toLocaleString(getCurrentLanguage())
              : '—',
          })}
        </span>
      )}
    </div>
  )
}
