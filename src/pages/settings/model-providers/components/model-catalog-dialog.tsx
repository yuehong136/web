import { useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BookOpen, ChevronDown, ChevronRight, Search } from 'lucide-react'
import { APIError } from '@/api/client'
import type { CatalogModel, CatalogOffer } from '@/api/llm-provider-types'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useFetchFactories } from '@/hooks/use-llm-request'
import {
  useCatalogModels,
  useCatalogDetail,
} from '@/hooks/use-model-provider-request'
import { providerNames, searchCatalog } from './model-catalog-search'

const PAGE_SIZE = 10
// Providers named on a row before the rest are counted.
const NAMED_PROVIDERS = 3

function CatalogError({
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

function CatalogDetails({ model }: { model: CatalogModel }) {
  const { t } = useTranslation()
  const yesNo = (value: boolean) => (value ? t('common.yes') : t('common.no'))
  const fields: [string, string | number | undefined][] = [
    [t('settings.models.form.modelType'), model.model_types.join(' · ')],
    [
      t('settings.models.modelCatalog.aliases'),
      model.alias.join(', ') || undefined,
    ],
    [t('settings.models.modelCatalog.context'), model.max_tokens],
    [t('settings.models.modelCatalog.output'), model.max_completion_tokens],
    [t('settings.models.modelCatalog.maxDimension'), model.max_dimension],
    [
      t('settings.models.modelCatalog.dimensions'),
      model.dimensions?.join(', ') || undefined,
    ],
    [t('settings.models.modelCatalog.documents'), model.max_documents],
    [t('settings.models.modelCatalog.characters'), model.max_chars],
    [
      t('settings.models.modelCatalog.tools'),
      model.is_tools === undefined ? undefined : yesNo(model.is_tools),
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
    <div className="grid gap-space-sm">
      <dl className="grid gap-space-sm rounded-radius-md bg-fill-muted p-space-md text-sm">
        {fields.map(
          ([label, value]) =>
            value !== undefined && (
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

/** Each provider's own preset, under the name that provider uses, as models.dev's model pages list them. */
function ProviderOffers({ offers }: { offers: CatalogOffer[] }) {
  const { t } = useTranslation()
  const region = (value: string) =>
    value === 'cn'
      ? t('settings.models.regions.cn')
      : value === 'intl'
        ? t('settings.models.regions.intl')
        : value
  return (
    <Table wrapperClassName="rounded-radius-md border border-line-subtle text-sm">
      <TableHeader>
        <TableRow>
          <TableHead>{t('settings.models.modelCatalog.provider')}</TableHead>
          <TableHead>{t('settings.models.modelCatalog.modelId')}</TableHead>
          <TableHead>{t('settings.models.modelCatalog.context')}</TableHead>
          <TableHead>{t('settings.models.modelCatalog.tools')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {offers.map((offer) => (
          <TableRow
            key={`${offer.provider_name}\n${offer.region}\n${offer.model_name}`}
          >
            <TableCell>
              {offer.provider_name}
              {offer.region && (
                <span className="text-fg-muted"> · {region(offer.region)}</span>
              )}
            </TableCell>
            <TableCell className="[overflow-wrap:anywhere]">
              {offer.model_name}
              <span className="block text-xs text-fg-muted">
                {offer.model_types.join(' · ')}
              </span>
            </TableCell>
            <TableCell className="tabular-nums">{offer.max_tokens}</TableCell>
            <TableCell>
              {offer.is_tools ? t('common.yes') : t('common.no')}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function ModelDetail({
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

function CatalogBrowser() {
  const { t } = useTranslation()
  const factories = useFetchFactories()
  const [provider, setProvider] = useState('')
  const [region, setRegion] = useState('')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState('')
  const [page, setPage] = useState(0)
  const list = useRef<HTMLUListElement>(null)
  const detailsId = useId()
  const query = useCatalogModels(provider, region)
  const rows = useMemo(
    () => searchCatalog(query.data ?? [], search),
    [query.data, search],
  )
  const lastPage = Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1)
  const current = Math.min(page, lastPage)
  const goTo = (next: number) => {
    setSelected('')
    setPage(next)
    if (list.current) list.current.scrollTop = 0
  }
  return (
    <DialogBody className="flex flex-col gap-space-md">
      <div className="flex flex-wrap items-center gap-space-sm">
        <div className="min-w-0 flex-1 basis-64">
          <Input
            type="search"
            aria-label={t('settings.models.modelCatalog.search')}
            placeholder={t('settings.models.modelCatalog.search')}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              goTo(0)
            }}
            leftIcon={<Search aria-hidden className="size-icon-sm" />}
          />
        </div>
        <SelectWithSearch
          className="min-w-0 flex-1 basis-44"
          ariaLabel={t('settings.models.modelCatalog.scope')}
          searchPlaceholder={t('settings.models.searchProviders')}
          options={[
            { value: '', label: t('settings.models.modelCatalog.all') },
            ...factories.factories.map(({ name }) => ({
              value: name,
              label: name,
            })),
          ]}
          value={provider}
          onChange={(value) => {
            setProvider(value)
            setRegion(
              value === 'SILICONFLOW' || value === 'Tongyi-Qianwen' ? 'cn' : '',
            )
            goTo(0)
          }}
        />
        {region && (
          <Select
            value={region}
            onValueChange={(value) => {
              setRegion(value)
              goTo(0)
            }}
          >
            <SelectTrigger
              aria-label={t('settings.models.form.region')}
              className="w-auto"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="cn">
                {t('settings.models.regions.cn')}
              </SelectItem>
              <SelectItem value="intl">
                {t('settings.models.regions.intl')}
              </SelectItem>
            </SelectContent>
          </Select>
        )}
      </div>
      {factories.isError && factories.error && (
        <CatalogError
          error={factories.error}
          retry={() => void factories.refetch()}
        />
      )}
      {query.isPending ? (
        <output>{t('common.loading')}</output>
      ) : query.isError ? (
        <CatalogError error={query.error} retry={() => void query.refetch()} />
      ) : rows.length === 0 ? (
        <output className="py-space-xl text-center text-sm text-fg-muted">
          {provider && !query.data.length
            ? t('settings.models.modelCatalog.empty')
            : t('common.noResults')}
        </output>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-space-sm text-xs text-fg-muted">
            <output>
              {t('settings.models.modelCatalog.results', {
                total: rows.length,
              })}
            </output>
            {lastPage > 0 && (
              <div className="flex items-center gap-space-xs">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!current}
                  onClick={() => goTo(current - 1)}
                >
                  {t('common.previousPage')}
                </Button>
                <span className="tabular-nums">
                  {current + 1} / {lastPage + 1}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={current >= lastPage}
                  onClick={() => goTo(current + 1)}
                >
                  {t('common.nextPage')}
                </Button>
              </div>
            )}
          </div>
          <ul
            ref={list}
            className="min-h-0 divide-y divide-line-subtle overflow-y-auto"
          >
            {rows
              .slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE)
              .map(({ row, spelling }) => {
                const expanded = selected === row.name
                const offeredBy = providerNames(row)
                const Arrow = expanded ? ChevronDown : ChevronRight
                return (
                  <li key={row.name} className="py-space-2xs">
                    <button
                      type="button"
                      className="flex w-full items-center gap-space-sm rounded-radius-md p-space-sm text-left text-sm text-fg hover:bg-fill-hover focus-visible:ring-2 focus-visible:ring-line-focus focus-visible:ring-inset"
                      aria-expanded={expanded}
                      aria-controls={expanded ? detailsId : undefined}
                      onClick={() => setSelected(expanded ? '' : row.name)}
                    >
                      <Arrow
                        aria-hidden
                        className="size-icon-sm shrink-0 text-fg-muted"
                      />
                      <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">
                        {row.name}
                        {spelling && (
                          <span className="block text-xs font-normal text-fg-muted">
                            {spelling}
                          </span>
                        )}
                        {offeredBy.length > 0 && (
                          <span className="block text-xs font-normal text-fg-muted">
                            {offeredBy.slice(0, NAMED_PROVIDERS).join(' · ')}
                            {offeredBy.length > NAMED_PROVIDERS &&
                              ` +${offeredBy.length - NAMED_PROVIDERS}`}
                          </span>
                        )}
                      </span>
                      <span className="max-w-[40%] text-right text-xs [overflow-wrap:anywhere] text-fg-muted">
                        {row.model_types.join(' · ')}
                      </span>
                    </button>
                    {expanded && (
                      <div id={detailsId}>
                        <ModelDetail
                          provider={provider}
                          region={region}
                          name={spelling ?? row.name}
                        />
                      </div>
                    )}
                  </li>
                )
              })}
          </ul>
        </>
      )}
    </DialogBody>
  )
}

export function ModelCatalogDialog() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <>
      <Button
        ref={trigger}
        variant="outline"
        size="sm"
        aria-label={t('settings.models.modelCatalog.title')}
        onClick={() => setOpen(true)}
      >
        <BookOpen aria-hidden className="size-icon-sm" />
        <span className="hidden sm:inline">
          {t('settings.models.modelCatalog.title')}
        </span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          modal
          size="lg"
          returnFocusRef={trigger}
          className="h-[min(42rem,85dvh)]"
        >
          <DialogHeader>
            <DialogTitle>{t('settings.models.modelCatalog.title')}</DialogTitle>
            <DialogDescription>
              {t('settings.models.modelCatalog.hint')}
            </DialogDescription>
          </DialogHeader>
          {open && <CatalogBrowser />}
        </DialogContent>
      </Dialog>
    </>
  )
}
