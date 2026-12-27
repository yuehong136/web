import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import {
  Activity,
  ArrowLeft,
  BookOpen,
  Boxes,
  HardDrive,
  Plug,
  Plus,
} from 'lucide-react'
import { apiClient } from '@/api/client'
import { modelProvidersAPI } from '@/api/llm-providers'
import { SettingsTemplate } from '@/components/page-templates/settings-template'
import {
  PageEmptyState,
  PageErrorState,
  PageLoadingState,
} from '@/components/patterns'
import { EmptyStart } from '@/components/patterns/empty-start'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { useFetchFactories } from '@/hooks/use-llm-request'
import { useFetchGatewayCatalog } from '@/hooks/use-model-gateway-request'
import { useModelProviderMutation } from '@/hooks/use-model-provider-mutation'
import {
  useModelDefaults,
  useModelProviders,
  useTenantModels,
} from '@/hooks/use-model-provider-request'
import { cn } from '@/lib/utils'
import { ApiKeyModal } from './components/api-key-modal'
import { ImageUsageDialog } from './components/image-usage-dialog'
import {
  buildConnectionCandidate,
  buildInstancePayload,
  saveProviderInstance,
} from './components/instance-payload'
import {
  ModelDiscoveryDialog,
  supportsModelDiscovery,
} from './components/model-discovery-dialog'
import { ModelCatalogDialog } from './components/model-catalog-dialog'
import { ProviderCatalogDialog } from './components/provider-catalog-dialog'
import { gatewayIndex } from './components/provider-health'
import { ProviderList, type ModelsSelection } from './components/provider-list'
import { SaveConnectionDraft } from './components/save-connection-draft'
import { ProviderRegionField } from './components/provider-region-field'
import { SystemSetting } from './components/system-setting'

const ProviderDetail = lazyPanel(async () => ({
  default: (await import('./components/provider-detail')).ProviderDetail,
}))

/**
 * Settings › Models as one workspace: the default models and every connected
 * provider in a list, the selected one beside it. `?provider=` selects a
 * provider; without it the default models show. On narrow screens the list
 * and the detail take turns.
 */
export function ModelProvidersPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const [dialog, setDialog] = useState<'usage' | 'catalog' | null>(null)
  const opener = useRef<HTMLElement>(null)
  const openDialog = (name: 'usage' | 'catalog', from: HTMLElement | null) => {
    opener.current = from
    setDialog(name)
  }
  const providerParam = params.get('provider')
  // Whether the URL names what to show; a phone shows the list until it does.
  const explicit = providerParam !== null || params.get('view') === 'defaults'
  const selection: ModelsSelection = providerParam
    ? { kind: 'provider', name: providerParam }
    : { kind: 'defaults' }
  const select = (next: ModelsSelection | null) =>
    setParams(
      next === null
        ? {}
        : next.kind === 'provider'
          ? { provider: next.name }
          : { view: 'defaults' },
      { replace: true },
    )

  const providers = useModelProviders()
  const models = useTenantModels()
  const defaults = useModelDefaults()
  const catalog = useFetchGatewayCatalog()
  const index = useMemo(() => gatewayIndex(catalog.data), [catalog.data])

  const [catalogOpen, setCatalogOpen] = useState(false)
  const mutation = useModelProviderMutation()
  const { factories } = useFetchFactories()
  const [manualMode, setManualMode] = useState(false)
  const [provider, setProvider] = useState('')
  const [pastedKey, setPastedKey] = useState('')
  const [name, setName] = useState('')
  const [region, setRegion] = useState('')
  const providerUrls = factories.find((item) => item.name === provider)?.url
  const close = () => {
    setProvider('')
    setPastedKey('')
    setName('')
    setRegion('')
    setManualMode(false)
  }
  const savedDraft = () => {
    select({ kind: 'provider', name: provider })
    close()
  }
  const open = (value: string, key = '') => {
    close()
    setCatalogOpen(false)
    setPastedKey(key)
    setProvider(value)
  }

  const connected = providers.data ?? []
  let body
  if (providers.isPending)
    body = (
      <PageLoadingState
        title={t('common.loading')}
        description={null}
        compact
      />
    )
  else if (providers.isError)
    body = (
      <PageErrorState
        title={t('settings.models.defaultsModelsFailed')}
        description={null}
        retryLabel={t('common.retry')}
        onRetry={() => void providers.refetch()}
        compact
      />
    )
  else if (connected.length === 0)
    body = (
      <EmptyStart
        ghost={false}
        title={t('settings.models.workspace.emptyTitle')}
        description={t('settings.models.workspace.emptyDescription')}
        paths={[
          {
            key: 'catalog',
            primary: true,
            icon: <Boxes />,
            iconClassName: 'bg-avatar-6-bg text-avatar-6-fg',
            title: t('settings.models.workspace.emptyCatalog'),
            description: t('settings.models.workspace.emptyCatalogHint'),
            cta: t('settings.models.browse'),
            onSelect: () => setCatalogOpen(true),
          },
          {
            key: 'local',
            icon: <HardDrive />,
            iconClassName: 'bg-avatar-4-bg text-avatar-4-fg',
            title: t('settings.models.workspace.emptyLocal'),
            description: t('settings.models.workspace.emptyLocalHint'),
            cta: t('settings.models.connect'),
            onSelect: () => open('Ollama'),
          },
          {
            key: 'compatible',
            icon: <Plug />,
            iconClassName: 'bg-avatar-2-bg text-avatar-2-fg',
            title: t('settings.models.workspace.emptyCompatible'),
            description: t('settings.models.workspace.emptyCompatibleHint'),
            cta: t('settings.models.connect'),
            onSelect: () => open('OpenAI-API-Compatible'),
          },
        ]}
      />
    )
  else
    body = (
      <div className="flex min-w-0 flex-col gap-space-lg lg:flex-row lg:items-start">
        <ProviderList
          className={cn(
            'lg:sticky lg:top-0 lg:flex lg:w-60 lg:shrink-0',
            explicit && 'hidden',
          )}
          providers={connected}
          models={models.data}
          defaults={defaults.data}
          index={index}
          selection={selection}
          onSelect={select}
          onConnect={() => setCatalogOpen(true)}
        />
        <div
          className={cn(
            'min-w-0 flex-1 flex-col gap-space-md lg:flex',
            explicit ? 'flex' : 'hidden',
          )}
        >
          <Button
            variant="ghost"
            size="sm"
            className="self-start lg:hidden"
            leftIcon={<ArrowLeft aria-hidden className="size-icon-sm" />}
            onClick={() => select(null)}
          >
            {t('settings.models.workspace.back')}
          </Button>
          {selection.kind === 'defaults' ? (
            <SystemSetting />
          ) : connected.some((item) => item.name === selection.name) ? (
            <ProviderDetail
              gatewayDefault={catalog.data?.new_models_enabled}
              key={selection.name}
              name={selection.name}
              models={models.data?.filter(
                (model) => model.provider_name === selection.name,
              )}
              modelsFailed={models.isError}
              defaults={defaults.data ?? []}
              index={index}
              onAddConnection={() => open(selection.name)}
              onRemoved={() => select({ kind: 'defaults' })}
            />
          ) : (
            <PageEmptyState
              compact
              title={t('settings.models.workspace.notConnected', {
                name: selection.name,
              })}
              description={null}
              action={
                <Button size="sm" onClick={() => open(selection.name)}>
                  {t('settings.models.connectNamed', { name: selection.name })}
                </Button>
              }
            />
          )}
        </div>
      </div>
    )

  return (
    <>
      <SettingsTemplate
        width="wide"
        description={t('settings.models.workspace.description')}
        actions={[
          {
            key: 'usage',
            label: t('settings.models.imageUsage.title'),
            icon: <Activity aria-hidden />,
            variant: 'outline',
            size: 'sm',
            onSelect: (from) => openDialog('usage', from),
          },
          {
            key: 'catalog',
            label: t('settings.models.modelCatalog.title'),
            icon: <BookOpen aria-hidden />,
            variant: 'outline',
            size: 'sm',
            onSelect: (from) => openDialog('catalog', from),
          },
          {
            key: 'connect',
            label: t('settings.models.connectProvider'),
            icon: <Plus aria-hidden />,
            size: 'sm',
            primary: true,
            onSelect: () => setCatalogOpen(true),
          },
        ]}
      >
        {body}
      </SettingsTemplate>
      <ImageUsageDialog
        open={dialog === 'usage'}
        onOpenChange={(next) => setDialog(next ? 'usage' : null)}
        returnFocusRef={opener}
      />
      <ModelCatalogDialog
        open={dialog === 'catalog'}
        onOpenChange={(next) => setDialog(next ? 'catalog' : null)}
        returnFocusRef={opener}
      />
      <ProviderCatalogDialog
        open={catalogOpen}
        onClose={() => setCatalogOpen(false)}
        onConnect={open}
      />
      {provider && supportsModelDiscovery(provider) && !manualMode && (
        <ModelDiscoveryDialog
          provider={provider}
          initialKey={pastedKey}
          close={close}
          configureManually={() => setManualMode(true)}
          onDraftSaved={savedDraft}
        />
      )}
      <ApiKeyModal
        isOpen={!!provider && (!supportsModelDiscovery(provider) || manualMode)}
        providerName={provider}
        defaultUrl={providerUrls?.default}
        initialKey={pastedKey}
        onClose={close}
        onVerify={async (key, baseUrl, fields = {}) => {
          const isCurrent = apiClient.captureOwner()
          const candidate = buildConnectionCandidate(
            provider,
            key,
            baseUrl,
            fields,
            region,
          )
          await modelProvidersAPI.verifyConnection(provider, candidate)
          if (!isCurrent())
            throw new DOMException('Request superseded', 'AbortError')
          return { isValid: true, logs: '' }
        }}
        onSave={async (key, baseUrl, fields = {}) => {
          const payload = buildInstancePayload(
            provider,
            name,
            key,
            baseUrl,
            fields,
            region,
          )
          await mutation.mutateAsync(async (isCurrent) =>
            saveProviderInstance({
              provider,
              payload,
              isCurrent,
            }),
          )
        }}
      >
        {(invalidate) => (
          <div className="flex flex-col gap-space-sm">
            <Label htmlFor="model-instance-name">
              {t('settings.models.instances.name')}
            </Label>
            <Input
              id="model-instance-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
            <SaveConnectionDraft
              provider={provider}
              name={name.trim()}
              onSaved={savedDraft}
            />
            <ProviderRegionField
              provider={provider}
              value={region}
              onChange={(value) => {
                invalidate()
                setRegion(value)
              }}
              urls={providerUrls}
            />
          </div>
        )}
      </ApiKeyModal>
    </>
  )
}
export default ModelProvidersPage
