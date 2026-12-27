import { useState } from 'react'
import {
  Boxes,
  ChevronsDownUp,
  ChevronsUpDown,
  Globe,
  Route,
  Search,
  SearchX,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type {
  GatewayCatalog,
  GatewayCatalogModel,
  GatewayModelState,
} from '@/api/model-gateway'
import { FilterChip, PageEmptyState } from '@/components/patterns'
import { ToolbarRow } from '@/components/patterns/toolbar-row'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useIsPhone } from '@/hooks/use-media-query'
import {
  groupCatalog,
  hasCapability,
  isCallable,
  unsupportedProviders,
  type CapabilityFilter,
} from '../../catalog'
import {
  EXPAND_ALL_MAX_MODELS,
  useCatalogExpansionStore,
  useGroupExpansion,
} from '../../expansion'
import { ROUTES_PARAM, WEB_SEARCH_PARAM } from '../../constants'
import { PREFIX } from '../../utils'
import { ConnectionCard } from './connection-card'
import { searchProvider } from '../../web-search'
import { ModelRoutesDialog } from './model-routes-dialog'
import { WebSearchDialog } from './web-search-dialog'
import { ModelSettingsDialog } from './model-settings-dialog'
import { NewModelsDefault } from './new-models-default'
import { UnsupportedProviderCard } from './unsupported-provider-card'

const CAPABILITIES = [
  'chat',
  'image2text',
  'embedding',
  'rerank',
  'image_generation',
  'video_generation',
  'speech2text',
  'tts',
] as const satisfies readonly CapabilityFilter[]
const STATES: GatewayModelState[] = ['callable', 'closed', 'unavailable']

function matchesSearch(model: GatewayCatalogModel, query: string) {
  if (!query) return true
  const haystack = [
    ...model.names,
    model.model_name,
    model.provider,
    model.instance_name,
  ]
  return haystack.some((value) => value.toLowerCase().includes(query))
}

/**
 * The catalog: every registered model of every connection, with the open
 * switch that caps what any key can call.
 */
export function ModelsPanel({ catalog }: { catalog: GatewayCatalog }) {
  const { t } = useTranslation()
  const phone = useIsPhone()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [capability, setCapability] = useState<CapabilityFilter>('all')
  const [providers, setProviders] = useState<string[]>([])
  const [states, setStates] = useState<string[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const editing = catalog.models.find((model) => model.model_id === editingId)

  const query = search.trim().toLowerCase()
  const groups = groupCatalog(
    catalog,
    (model) =>
      matchesSearch(model, query) &&
      hasCapability(model, capability) &&
      (providers.length === 0 || providers.includes(model.provider)) &&
      (states.length === 0 || states.includes(model.state)),
  )
  const unsupported = unsupportedProviders(catalog)
  const counted = catalog.models.filter(
    (model) => !unsupported.has(model.provider),
  )
  const capabilities = CAPABILITIES.map((value) => ({
    value,
    label: t(`${PREFIX}.capabilities.${value}`),
  }))
  const providerOptions = [
    ...new Set(catalog.models.map((model) => model.provider)),
  ].map((provider) => ({ value: provider, label: provider }))
  const connections = groups
    .filter((group) => !group.unsupported)
    .flatMap((group) => group.connections)
  const connectionIds = connections.map((connection) => connection.instance_id)
  // A long catalog opens collapsed; a search or a provider pick opens what
  // it found without touching the cards the user opened or closed.
  const expansion = useGroupExpansion({
    chosen: useCatalogExpansionStore((state) => state.chosen),
    onChoose: useCatalogExpansionStore((state) => state.choose),
    defaultOpen: () => counted.length <= EXPAND_ALL_MAX_MODELS,
    searchKey: [query, ...providers, ...states].filter(Boolean).join(' '),
  })
  const anyOpen = connectionIds.some(expansion.isOpen)

  if (catalog.models.length === 0)
    return (
      <div className="flex flex-col gap-space-lg">
        <Intro catalog={catalog} />
        <PageEmptyState
          title={t(`${PREFIX}.models.empty`)}
          description={t(`${PREFIX}.models.emptyDescription`)}
          icon={<Boxes className="size-icon-lg" aria-hidden="true" />}
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate('/settings/model-providers')}
            >
              {t(`${PREFIX}.models.goProviders`)}
            </Button>
          }
        />
      </div>
    )

  return (
    <div className="flex flex-col gap-space-lg">
      <Intro catalog={catalog} />
      <div className="flex flex-wrap items-center gap-space-sm">
        <div className="w-full sm:w-64">
          <Input
            type="search"
            inputSize="sm"
            aria-label={t(`${PREFIX}.models.search`)}
            placeholder={t(`${PREFIX}.models.search`)}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            leftIcon={<Search className="size-icon-sm" aria-hidden="true" />}
          />
        </div>
        <ToolbarRow
          after={
            <p className="ml-auto text-sm text-fg-subtle" aria-live="polite">
              {[
                t(`${PREFIX}.models.summary`, {
                  open: counted.filter(isCallable).length,
                  total: counted.length,
                }),
                unsupported.size > 0
                  ? t(`${PREFIX}.models.unsupportedSummary`, {
                      count: unsupported.size,
                    })
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          }
        >
          {phone ? (
            <FilterChip
              filter={{
                key: 'capability',
                label: t(`${PREFIX}.capabilityFilter.allCapabilities`),
                options: capabilities,
                value: capability === 'all' ? [] : [capability],
                selection: 'single',
              }}
              onChange={([value]) =>
                setCapability((value as CapabilityFilter | undefined) ?? 'all')
              }
            />
          ) : (
            <SegmentedControl
              size="sm"
              className="max-w-full overflow-x-auto"
              aria-label={t(`${PREFIX}.capabilityFilter.label`)}
              value={capability}
              onValueChange={setCapability}
              options={[
                { value: 'all', label: t(`${PREFIX}.capabilityFilter.all`) },
                ...capabilities,
              ]}
            />
          )}
          <FilterChip
            filter={{
              key: 'provider',
              label: t(`${PREFIX}.models.allProviders`),
              options: providerOptions,
              value: providers,
              selection: 'single',
            }}
            onChange={setProviders}
          />
          <FilterChip
            filter={{
              key: 'state',
              label: t(`${PREFIX}.models.allStates`),
              options: STATES.map((state) => ({
                value: state,
                label: t(`${PREFIX}.models.stateFilter.${state}`),
              })),
              value: states,
              selection: 'single',
            }}
            onChange={setStates}
          />
          {connections.length > 1 ? (
            <Button
              size="sm"
              variant="ghost"
              leftIcon={
                anyOpen ? (
                  <ChevronsDownUp className="size-icon-sm" aria-hidden="true" />
                ) : (
                  <ChevronsUpDown className="size-icon-sm" aria-hidden="true" />
                )
              }
              onClick={() => expansion.setAll(connectionIds, !anyOpen)}
            >
              {t(`${PREFIX}.models.${anyOpen ? 'collapseAll' : 'expandAll'}`)}
            </Button>
          ) : null}
        </ToolbarRow>
      </div>

      {groups.length === 0 ? (
        <PageEmptyState
          title={t(`${PREFIX}.models.noMatch`)}
          description={t(`${PREFIX}.models.noMatchDescription`)}
          icon={<SearchX className="size-icon-lg" aria-hidden="true" />}
        />
      ) : null}
      {connections.map((connection) => (
        <ConnectionCard
          key={connection.instance_id}
          connection={connection}
          allModels={catalog.models.filter(
            (model) => model.instance_id === connection.instance_id,
          )}
          open={expansion.isOpen(connection.instance_id)}
          onOpenChange={(open) =>
            expansion.setOpen(connection.instance_id, open)
          }
          onEdit={(model) => setEditingId(model.model_id)}
        />
      ))}
      {groups
        .filter((group) => group.unsupported)
        .map((group) => (
          <UnsupportedProviderCard key={group.provider} group={group} />
        ))}

      {editing ? (
        <ModelSettingsDialog
          model={editing}
          onClose={() => setEditingId(null)}
        />
      ) : null}
    </div>
  )
}

function Intro({ catalog }: { catalog: GatewayCatalog }) {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  // In the URL, so the client guides can link straight to the rules.
  const editing = params.get(ROUTES_PARAM) === '1'
  const searching = params.get(WEB_SEARCH_PARAM) === '1'
  const setOpen = (name: string, open: boolean) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (open) next.set(name, '1')
        else next.delete(name)
        return next
      },
      { replace: true },
    )
  const setEditing = (open: boolean) => setOpen(ROUTES_PARAM, open)
  const routes = catalog.model_routes
  const search = catalog.web_search
  return (
    <div className="flex flex-wrap items-start justify-between gap-space-md">
      <p className="max-w-2xl min-w-0 flex-1 basis-80 text-sm text-fg-muted">
        {t(`${PREFIX}.models.intro`)}
      </p>
      <div className="flex flex-wrap items-center gap-x-space-lg gap-y-space-sm md:shrink-0">
        {/* Older servers have no model routes. */}
        {routes ? (
          <Button
            size="sm"
            variant="outline"
            title={t(`${PREFIX}.models.routes.buttonHint`)}
            leftIcon={<Route className="size-icon-sm" aria-hidden="true" />}
            onClick={() => setEditing(true)}
          >
            {routes.length > 0
              ? t(`${PREFIX}.models.routes.buttonCount`, {
                  count: routes.length,
                })
              : t(`${PREFIX}.models.routes.button`)}
          </Button>
        ) : null}
        {/* Older servers run no web searches. */}
        {search !== undefined ? (
          <Button
            size="sm"
            variant="outline"
            title={t(`${PREFIX}.models.webSearch.buttonHint`)}
            leftIcon={<Globe className="size-icon-sm" aria-hidden="true" />}
            onClick={() => setOpen(WEB_SEARCH_PARAM, true)}
          >
            {search
              ? t(`${PREFIX}.models.webSearch.buttonOn`, {
                  name:
                    searchProvider(search.provider)?.label ?? search.provider,
                })
              : t(`${PREFIX}.models.webSearch.button`)}
          </Button>
        ) : null}
        <NewModelsDefault enabled={catalog.new_models_enabled} />
      </div>
      {search !== undefined && searching ? (
        <WebSearchDialog
          catalog={catalog}
          onClose={() => setOpen(WEB_SEARCH_PARAM, false)}
        />
      ) : null}
      {routes && editing ? (
        <ModelRoutesDialog
          catalog={catalog}
          onClose={() => setEditing(false)}
        />
      ) : null}
    </div>
  )
}
