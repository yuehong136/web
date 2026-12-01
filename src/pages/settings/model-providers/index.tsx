import { useFetchFactories } from '@/hooks/use-llm-request'
import { ProviderRegionField } from './components/provider-region-field'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useModelProviderMutation } from '@/hooks/use-model-provider-request'
import { SystemSetting } from './components/system-setting'
import { UsedModels } from './components/used-models'
import { AvailableModels } from './components/available-models'
import { ApiKeyModal } from './components/api-key-modal'
import {
  ModelDiscoveryDialog,
  supportsModelDiscovery,
} from './components/model-discovery-dialog'
import {
  buildInstancePayload,
  buildConnectionCandidate,
  saveProviderInstance,
} from './components/instance-payload'
import { apiClient } from '@/api/client'
import { modelProvidersAPI } from '@/api/llm-providers'
import { useSearchParams } from 'react-router-dom'
import { SettingsTemplate } from '@/components/page-templates/settings-template'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConnectedProviders } from './components/connected-providers'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Plus } from 'lucide-react'
import { ProviderCatalog } from './components/provider-catalog'

type ModelsTab = 'defaults' | 'providers'

export function ModelProvidersPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const tab: ModelsTab =
    params.get('tab') === 'providers' ? 'providers' : 'defaults'
  // `?provider=` scrolls the Providers tab to that provider's card.
  const revealProvider = tab === 'providers' ? params.get('provider') : null
  const setTab = (next: ModelsTab, focusProvider?: string) =>
    setParams(
      next === 'defaults'
        ? {}
        : focusProvider
          ? { tab: next, provider: focusProvider }
          : { tab: next },
      { replace: true },
    )
  const [searchRequest, setSearchRequest] = useState(0)
  const browseCatalog = () => {
    setTab('providers')
    setSearchRequest((count) => count + 1)
  }
  const mutation = useModelProviderMutation()
  const { factories } = useFetchFactories()
  const [manualMode, setManualMode] = useState(false)
  const [provider, setProvider] = useState(''),
    [name, setName] = useState(''),
    [region, setRegion] = useState('')
  const providerUrls = factories.find((item) => item.name === provider)?.url
  const close = () => {
    setProvider('')
    setName('')
    setRegion('')
    setManualMode(false)
  }
  const open = (value: string) => {
    close()
    setProvider(value)
  }
  return (
    <Tabs
      value={tab}
      onValueChange={(value) => {
        // Switching tabs by hand keeps focus on the tab strip.
        setSearchRequest(0)
        setTab(value as ModelsTab)
      }}
      className="h-full"
    >
      <SettingsTemplate
        tabs={
          <TabsList
            aria-label={t('settings.models.tabs.label')}
            className="min-h-0 border-b-0"
          >
            <TabsTrigger value="defaults">
              {t('settings.models.tabs.defaults')}
            </TabsTrigger>
            <TabsTrigger value="providers">
              {t('settings.models.tabs.providers')}
            </TabsTrigger>
          </TabsList>
        }
        width="wide"
        description={t(
          tab === 'defaults'
            ? 'settings.models.defaultDescription'
            : 'settings.models.providersDescription',
        )}
        actions={
          <Button
            size="sm"
            leftIcon={<Plus aria-hidden className="size-icon-sm" />}
            onClick={browseCatalog}
          >
            {t('settings.models.connectProvider')}
          </Button>
        }
      >
        <TabsContent value="defaults" className="mt-0">
          <SystemSetting />
          <ConnectedProviders onManage={(name) => setTab('providers', name)} />
          <ProviderCatalog onConnect={open} onBrowseAll={browseCatalog} />
        </TabsContent>
        <TabsContent value="providers" className="mt-0">
          <UsedModels handleAddModel={open} revealProvider={revealProvider} />
          <div className="mt-space-xl">
            <AvailableModels
              handleAddModel={open}
              focusSearchRequest={searchRequest}
            />
          </div>
        </TabsContent>
      </SettingsTemplate>
      {provider && supportsModelDiscovery(provider) && !manualMode && (
        <ModelDiscoveryDialog
          provider={provider}
          close={close}
          configureManually={() => setManualMode(true)}
        />
      )}
      <ApiKeyModal
        isOpen={!!provider && (!supportsModelDiscovery(provider) || manualMode)}
        providerName={provider}
        defaultUrl={providerUrls?.default}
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
    </Tabs>
  )
}
export default ModelProvidersPage
