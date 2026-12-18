import { useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Layers,
  Search,
} from 'lucide-react'
import {
  MODEL_CAPABILITY_ICONS,
  modelCapabilityKind,
} from '@/components/models/model-capabilities'
import { ModelLogo } from '@/components/models/model-logo'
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
import { ProviderIcon } from '@/components/ui/provider-icon'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useFetchFactories } from '@/hooks/use-llm-request'
import { useCatalogModels } from '@/hooks/use-model-provider-request'
import { cn } from '@/lib/utils'
import { CatalogError, ModelDetail } from './model-catalog-details'
import {
  CapabilityIcons,
  ContextSize,
  ProviderStack,
  useCapabilityName,
} from './model-catalog-parts'
import {
  capabilityCounts,
  catalogCapabilities,
  providerNames,
  searchCatalog,
  withCapabilities,
  type CatalogMatch,
} from './model-catalog-search'

const PAGE_SIZE = 10

// The provider page's capability filter chips.
const chip = (pressed: boolean) =>
  cn(
    'inline-flex min-h-[var(--control-height-sm)] items-center gap-space-xs rounded-radius-sm border px-space-sm text-xs outline-hidden transition-colors focus-visible:ring-2 focus-visible:ring-line-focus',
    pressed
      ? 'border-line-strong bg-accent-soft text-fg'
      : 'border-line text-fg-muted hover:bg-fill-hover',
  )

function CapabilityFilter({
  counts,
  total,
  selected,
  onChange,
}: {
  counts: Map<string, number>
  total: number
  selected: readonly string[]
  onChange: (selected: string[]) => void
}) {
  const { t } = useTranslation()
  const name = useCapabilityName()
  const shown = [
    ...counts.keys(),
    ...selected.filter((capability) => !counts.has(capability)),
  ]
  return (
    <fieldset
      aria-label={t('settings.models.filterCapabilities')}
      className="flex flex-wrap gap-space-xs"
    >
      <button
        type="button"
        aria-pressed={selected.length === 0}
        onClick={() => onChange([])}
        className={chip(selected.length === 0)}
      >
        {t('settings.models.allProviders')}
        <span className="text-fg-subtle tabular-nums">{total}</span>
      </button>
      {shown.map((capability) => {
        const pressed = selected.includes(capability)
        const kind = modelCapabilityKind(capability)
        const Icon = kind ? MODEL_CAPABILITY_ICONS[kind] : null
        return (
          <button
            key={capability}
            type="button"
            aria-pressed={pressed}
            onClick={() =>
              onChange(
                pressed
                  ? selected.filter((item) => item !== capability)
                  : [...selected, capability],
              )
            }
            className={chip(pressed)}
          >
            {Icon && (
              <Icon aria-hidden strokeWidth={1.65} className="size-3.5" />
            )}
            {name(capability)}
            <span className="text-fg-subtle tabular-nums">
              {counts.get(capability) ?? 0}
            </span>
          </button>
        )
      })}
    </fieldset>
  )
}

function CatalogRow({
  match: { row, spelling },
  provider,
  expanded,
  detailsId,
  onToggle,
}: {
  match: CatalogMatch
  /** The catalog's provider, when one is chosen. */
  provider: string
  expanded: boolean
  detailsId: string
  onToggle: () => void
}) {
  const { t } = useTranslation()
  const offeredBy = providerNames(row)
  const Arrow = expanded ? ChevronDown : ChevronRight
  return (
    <button
      type="button"
      className="flex w-full flex-wrap items-center gap-x-space-sm gap-y-space-xs rounded-radius-md p-space-sm text-left text-sm text-fg hover:bg-fill-hover focus-visible:ring-2 focus-visible:ring-line-focus focus-visible:ring-inset"
      aria-expanded={expanded}
      aria-controls={expanded ? detailsId : undefined}
      onClick={onToggle}
    >
      <Arrow aria-hidden className="size-icon-sm shrink-0 text-fg-muted" />
      <ModelLogo
        spellings={[row.name, ...row.alias]}
        provider={offeredBy[0] ?? (provider || undefined)}
      />
      <span className="min-w-48 flex-1 basis-0">
        <span className="block font-medium [overflow-wrap:anywhere]">
          {row.name}
        </span>
        {spelling && (
          <span className="block text-xs [overflow-wrap:anywhere] text-fg-muted">
            {t('settings.models.modelCatalog.matched')}{' '}
            <code className="font-mono">{spelling}</code>
          </span>
        )}
        {offeredBy.length > 0 && <ProviderStack names={offeredBy} />}
      </span>
      <span className="ml-auto flex items-center gap-space-2xs">
        <CapabilityIcons
          capabilities={catalogCapabilities(row.model_types, row.is_tools)}
        />
        {row.max_tokens ? <ContextSize tokens={row.max_tokens} /> : null}
      </span>
    </button>
  )
}

function CatalogBrowser() {
  const { t } = useTranslation()
  const capabilityName = useCapabilityName()
  const factories = useFetchFactories()
  const [provider, setProvider] = useState('')
  const [region, setRegion] = useState('')
  const [search, setSearch] = useState('')
  const [capabilities, setCapabilities] = useState<string[]>([])
  const [selected, setSelected] = useState('')
  const [page, setPage] = useState(0)
  const list = useRef<HTMLUListElement>(null)
  const detailsId = useId()
  const query = useCatalogModels(provider, region)
  const found = useMemo(
    () => searchCatalog(query.data ?? [], search, capabilityName),
    [query.data, search, capabilityName],
  )
  const counts = useMemo(() => capabilityCounts(found), [found])
  const rows = useMemo(
    () => withCapabilities(found, capabilities),
    [found, capabilities],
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
            {
              value: '',
              label: t('settings.models.modelCatalog.all'),
              icon: <Layers aria-hidden className="size-5 text-fg-muted" />,
            },
            ...factories.factories.map(({ name }) => ({
              value: name,
              label: name,
              icon: (
                <ProviderIcon provider={name} className="size-5" size={20} />
              ),
            })),
          ]}
          value={provider}
          onChange={(value) => {
            setProvider(value)
            setRegion(
              value === 'SILICONFLOW' || value === 'Tongyi-Qianwen' ? 'cn' : '',
            )
            setCapabilities([])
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
      ) : (
        <>
          {found.length > 0 && (
            <CapabilityFilter
              counts={counts}
              total={found.length}
              selected={capabilities}
              onChange={(next) => {
                setCapabilities(next)
                goTo(0)
              }}
            />
          )}
          {rows.length === 0 ? (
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
                  .map((match) => {
                    const expanded = selected === match.row.name
                    return (
                      <li key={match.row.name} className="py-space-2xs">
                        <CatalogRow
                          match={match}
                          provider={provider}
                          expanded={expanded}
                          detailsId={detailsId}
                          onToggle={() =>
                            setSelected(expanded ? '' : match.row.name)
                          }
                        />
                        {expanded && (
                          <div
                            id={detailsId}
                            className="px-space-sm pb-space-sm sm:pl-14"
                          >
                            <ModelDetail
                              provider={provider}
                              region={region}
                              name={match.spelling ?? match.row.name}
                            />
                          </div>
                        )}
                      </li>
                    )
                  })}
              </ul>
            </>
          )}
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
