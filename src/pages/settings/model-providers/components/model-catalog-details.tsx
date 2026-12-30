import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Copy } from 'lucide-react'
import { APIError } from '@/api/client'
import type { CatalogModel, CatalogOffer } from '@/api/llm-provider-types'
import { ModelCapabilities } from '@/components/models/model-capabilities'
import { formatTokenCount } from '@/components/models/token-count'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tooltip } from '@/components/ui/tooltip'
import { useCatalogDetail } from '@/hooks/use-model-provider-request'
import { useCopyFeedback } from '@/hooks/use-copy-feedback'
import { cn } from '@/lib/utils'
import { getCurrentLanguage } from '@/locales/i18n'
import { CapabilityIcons, ContextSize } from './model-catalog-parts'
import { catalogCapabilities } from './model-catalog-search'

export function CatalogError({
  error,
  retry,
  detail = false,
}: {
  error: Error
  retry: () => void
  detail?: boolean
}) {
  const { t } = useTranslation()
  const denied = error instanceof APIError && error.status === 403
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-space-sm py-space-sm text-sm text-fg"
    >
      {denied
        ? t('common.errors.forbidden')
        : detail
          ? t('settings.models.modelCatalog.detailFailed')
          : t('settings.models.modelCatalog.failed')}
      {!denied && (
        <Button size="sm" variant="outline" onClick={retry}>
          {t('common.retry')}
        </Button>
      )}
    </div>
  )
}

const grouped = (value: number) =>
  new Intl.NumberFormat(getCurrentLanguage()).format(value)

/** A token count in full, with the short form catalogs use beside it. */
function TokenCount({ value }: { value: number }) {
  return (
    <span className="tabular-nums">
      {grouped(value)}
      {value >= 1024 && (
        <span className="ml-space-xs text-xs text-fg-muted">
          {formatTokenCount(value)}
        </span>
      )}
    </span>
  )
}

function CatalogDetails({ model }: { model: CatalogModel }) {
  const { t } = useTranslation()
  const yesNo = (value: boolean) => (value ? t('common.yes') : t('common.no'))
  const fields: [string, ReactNode][] = [
    [
      t('settings.models.form.modelType'),
      <ModelCapabilities key="types" types={model.model_types} />,
    ],
    [
      t('settings.models.modelCatalog.aliases'),
      model.alias.length > 0 && (
        <span className="flex flex-wrap gap-space-2xs">
          {model.alias.map((alias) => (
            <code
              key={alias}
              className="rounded-radius-sm bg-fill-muted px-space-xs font-mono text-xs"
            >
              {alias}
            </code>
          ))}
        </span>
      ),
    ],
    [
      t('settings.models.modelCatalog.context'),
      // Presets without a token limit (image, video, speech) declare 0.
      !!model.context_length && <TokenCount value={model.context_length} />,
    ],
    [
      t('settings.models.modelCatalog.output'),
      model.max_output !== undefined && <TokenCount value={model.max_output} />,
    ],
    [
      t('settings.models.modelCatalog.maxDimension'),
      model.max_dimension !== undefined && grouped(model.max_dimension),
    ],
    [
      t('settings.models.modelCatalog.dimensions'),
      model.dimensions?.length && model.dimensions.map(grouped).join(', '),
    ],
    [
      t('settings.models.modelCatalog.documents'),
      model.max_documents !== undefined && grouped(model.max_documents),
    ],
    [
      t('settings.models.modelCatalog.characters'),
      model.max_chars !== undefined && grouped(model.max_chars),
    ],
    [
      t('settings.models.modelCatalog.tools'),
      model.is_tools !== undefined && yesNo(model.is_tools),
    ],
    [
      t('settings.models.modelCatalog.thinking'),
      model.thinking && yesNo(model.thinking.default_value),
    ],
    [
      t('settings.models.modelCatalog.clearThinking'),
      model.thinking && yesNo(model.thinking.clear_thinking),
    ],
  ]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-space-sm">
      <dl className="grid gap-space-sm rounded-radius-md bg-fill-muted p-space-md text-sm">
        {fields.map(
          ([label, value]) =>
            value !== undefined &&
            value !== false &&
            value !== 0 && (
              <div
                key={label}
                className="grid gap-space-2xs sm:grid-cols-[12rem_1fr]"
              >
                <dt className="text-fg-muted">{label}</dt>
                <dd className="min-w-0 [overflow-wrap:anywhere] text-fg">
                  {value}
                </dd>
              </div>
            ),
        )}
      </dl>
      {model.providers?.length ? (
        <ProviderOffers offers={model.providers} />
      ) : null}
    </div>
  )
}

/**
 * Each provider's own preset under the name that provider uses, one line per
 * provider as LobeHub's model page and OpenRouter's and models.dev's provider
 * tables list them.
 */
function ProviderOffers({ offers }: { offers: CatalogOffer[] }) {
  const { t } = useTranslation()
  const { copiedStates, copyWithFeedback } = useCopyFeedback()
  const showOutput = offers.some((offer) => offer.max_output !== undefined)
  const region = (value: string) =>
    value === 'cn'
      ? t('settings.models.regions.cn')
      : value === 'intl'
        ? t('settings.models.regions.intl')
        : value
  return (
    <Table wrapperClassName="catalog-offers rounded-radius-md border border-line-subtle text-sm">
      <TableHeader>
        <TableRow>
          <TableHead>{t('settings.models.modelCatalog.provider')}</TableHead>
          <TableHead>{t('settings.models.modelCatalog.modelId')}</TableHead>
          <TableHead>
            {t('settings.models.modelCatalog.capabilities')}
          </TableHead>
          <TableHead>
            {t('settings.models.modelCatalog.contextShort')}
          </TableHead>
          {showOutput && (
            <TableHead className="whitespace-normal">
              {t('settings.models.modelCatalog.output')}
            </TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {offers.map((offer) => {
          const key = `${offer.provider_name}\n${offer.region}\n${offer.model_name}`
          const copied = Boolean(copiedStates[key])
          return (
            <TableRow key={key} className="group">
              <TableCell
                data-label={t('settings.models.modelCatalog.provider')}
              >
                <span className="flex items-center gap-space-sm whitespace-nowrap">
                  <ProviderLogo provider={offer.provider_name} size="sm" />
                  {offer.provider_name}
                  {offer.region && (
                    <span className="rounded-radius-sm bg-fill-muted px-space-xs text-xs text-fg-muted">
                      {region(offer.region)}
                    </span>
                  )}
                </span>
              </TableCell>
              <TableCell data-label={t('settings.models.modelCatalog.modelId')}>
                <span className="flex items-center gap-space-2xs">
                  <code className="min-w-0 font-mono text-xs [overflow-wrap:anywhere]">
                    {offer.model_name}
                  </code>
                  <Tooltip
                    content={copied ? t('common.copied') : t('common.copy')}
                    asChild
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className={cn(
                        'size-6 min-h-0 shrink-0 text-fg-subtle',
                        !copied &&
                          'opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100',
                      )}
                      aria-label={t(
                        'settings.models.modelCatalog.copyModelId',
                        {
                          name: offer.model_name,
                        },
                      )}
                      onClick={() =>
                        void copyWithFeedback(offer.model_name, key)
                      }
                    >
                      {copied ? (
                        <Check className="size-icon-xs" aria-hidden />
                      ) : (
                        <Copy className="size-icon-xs" aria-hidden />
                      )}
                    </Button>
                  </Tooltip>
                </span>
              </TableCell>
              <TableCell
                data-label={t('settings.models.modelCatalog.capabilities')}
              >
                <CapabilityIcons
                  compact
                  capabilities={catalogCapabilities(
                    offer.model_types,
                    offer.is_tools,
                  )}
                />
              </TableCell>
              <TableCell
                data-label={t('settings.models.modelCatalog.contextShort')}
              >
                {offer.context_length ? (
                  <ContextSize plain tokens={offer.context_length} />
                ) : (
                  <span className="text-fg-muted">—</span>
                )}
              </TableCell>
              {showOutput && (
                <TableCell
                  data-label={t('settings.models.modelCatalog.output')}
                  className="tabular-nums"
                >
                  {offer.max_output !== undefined ? (
                    grouped(offer.max_output)
                  ) : (
                    <span className="text-fg-muted">—</span>
                  )}
                </TableCell>
              )}
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}

export function ModelDetail({
  provider,
  region,
  name,
}: {
  provider: string
  region: string
  name: string
}) {
  const { t } = useTranslation()
  const query = useCatalogDetail(provider, region, name)
  if (query.isPending) return <output>{t('common.loading')}</output>
  if (query.isError)
    return (
      <CatalogError
        error={query.error}
        retry={() => void query.refetch()}
        detail
      />
    )
  return <CatalogDetails model={query.data} />
}
