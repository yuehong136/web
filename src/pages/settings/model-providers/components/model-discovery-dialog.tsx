import {
  failedProbes,
  probeTimedOut,
  type ProbeResult,
} from '@/api/provider-verification'
import { VerificationResults } from './verification-results'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { apiClient } from '@/api/client'
import { modelProvidersAPI } from '@/api/llm-providers'
import type {
  ConnectionCandidate,
  InstanceInput,
  InstanceModelInput,
  ModelDiscoveryPage,
  ModelInstance,
} from '@/api/llm-provider-types'
import { useModelProviderMutation } from '@/hooks/use-model-provider-mutation'
import { useAuthStore } from '@/stores/auth'
import { DEFAULT_BASE_URLS } from '../constants'
import { AimlapiAuthorization } from './aimlapi-authorization'
import { SaveConnectionDraft } from './save-connection-draft'
import { CustomModelDrafts } from './custom-model-drafts'
import { DiscoverySelection } from './discovery-selection'
import { DiscoveredModelPicker } from './discovered-model-picker'
import { useProviderFeedback } from './use-provider-feedback'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { ModelConfigurationHeader } from './model-configuration-header'
import {
  PageEmptyState,
  PageErrorState,
  PageLoadingState,
} from '@/components/patterns/page-states'

import type { NewConnection, DiscoveredSelection } from './connection-batch'
import { discoveredModelRegistration } from './instance-payload'
export {
  discoveredModelRegistration,
  supportsModelDiscovery,
} from './instance-payload'

type Props = {
  staged?: NewConnection
  stageOnly?: boolean
  onStage?: (input: InstanceInput, discovery: DiscoveredSelection) => void
  provider: string
  close: () => void
  configureManually?: () => void
  onSaved?: (created: ModelInstance) => void
  /** A key the user already pasted elsewhere (provider catalog). */
  initialKey?: string
}
export function ModelDiscoveryDialog(props: Props) {
  const owner = useAuthStore(
    (state) => `${state.user?.id ?? ''}:${state.user?.tenant_id ?? ''}`,
  )
  return (
    <ModelDiscoveryForm
      key={`${owner}:${props.provider}:${props.staged?.id ?? ''}`}
      {...props}
    />
  )
}

function ModelDiscoveryForm({
  provider,
  close,
  configureManually,
  onSaved,
  staged,
  stageOnly,
  onStage,
  initialKey = '',
}: Props) {
  const { t } = useTranslation()
  const prior = staged?.input
  const restored = staged?.discovery
  const [name, setName] = useState(prior?.instance_name ?? '')
  const [key, setKey] = useState(prior?.api_key ?? initialKey)
  const [url, setUrl] = useState(
    prior?.base_url ??
      (provider === 'Ollama'
        ? 'http://127.0.0.1:11434'
        : (DEFAULT_BASE_URLS[provider] ?? '')),
  )
  const gateway = provider === 'New API'
  const aimlapi = provider === 'aimlapi.com'
  const officialAimlapi =
    aimlapi && url.trim().replace(/\/+$/, '') === DEFAULT_BASE_URLS[provider]
  const [connected, setConnected] = useState(false)

  const requiresKey =
    gateway || aimlapi || provider === 'RAGcon' || provider === 'VolcEngine'
  const optionalKeyEndpoint = [
    'Ollama',
    'FunASR',
    'LocalAI',
    'LM-Studio',
    'Xinference',
    'VLLM',
  ].includes(provider)
  const requiresUrl =
    optionalKeyEndpoint ||
    gateway ||
    provider === 'RAGcon' ||
    provider === 'OpenAI-API-Compatible'
  const ready = (!requiresKey || !!key.trim()) && (!requiresUrl || !!url.trim())
  // Public catalogs can still be discovered without the credential required for an actual probe.
  const canVerify =
    ready && (!!key.trim() || optionalKeyEndpoint || provider === 'MinerU')
  const [edits, setEdits] = useState(
    restored?.edits ?? new Map<string, InstanceModelInput>(),
  )
  const [region, setRegion] = useState(prior?.region ?? '')
  const [page, setPage] = useState<ModelDiscoveryPage | undefined>(
    restored?.page,
  )
  const [selected, setSelected] = useState<Map<string, InstanceModelInput>>(
    () =>
      new Map(prior?.custom_models?.map((model) => [model.model_name, model])),
  )
  const [customModels, setCustomModels] = useState(
    restored?.customModels ?? new Map<string, InstanceModelInput>(),
  )
  const [discoveredNames, setDiscoveredNames] = useState(
    restored?.discoveredNames ?? new Set<string>(),
  )
  const [phase, setPhase] = useState<
    'idle' | 'discovering' | 'verifying' | 'saving'
  >('idle')
  const [discoveryFailed, setDiscoveryFailed] = useState(false)
  const [failure, setFailure] = useState<'verify' | 'save' | 'timeout'>()
  const [checks, setChecks] = useState<ProbeResult[]>()
  const [verified, setVerified] = useState(!!prior)
  const scrollArea = useProviderFeedback<HTMLDivElement>(
    failure ?? (verified ? true : null),
  )
  const mutation = useModelProviderMutation<ModelInstance>()
  const controller = useRef<AbortController | null>(null)
  const generation = useRef(0)
  useEffect(
    () => () => {
      generation.current += 1
      controller.current?.abort()
    },
    [],
  )
  const pending = phase !== 'idle'
  const invalidate = () => {
    setVerified(false)
    setChecks(undefined)
    setFailure(undefined)
  }
  const credentialsChanged = (
    setter: (value: string) => void,
    value: string,
  ) => {
    generation.current += 1
    controller.current?.abort()
    if (aimlapi) {
      setConnected(false)
      // A device grant belongs to the official host. This also protects a reopened draft.
      if (setter === setUrl) setKey('')
    }
    setter(value)
    setPhase('idle')
    setPage(undefined)
    setEdits(new Map())
    setSelected(
      (current) =>
        new Map([...current].filter(([name]) => customModels.has(name))),
    )
    setDiscoveredNames(new Set())
    setDiscoveryFailed(false)
    invalidate()
  }
  const begin = () => {
    controller.current?.abort()
    const abort = new AbortController()
    controller.current = abort
    const token = ++generation.current
    const owner = apiClient.captureOwner()
    return {
      signal: abort.signal,
      current: () =>
        owner() && token === generation.current && !abort.signal.aborted,
    }
  }
  /** `pasted` is a key that has not reached state yet (paste, catalog). */
  const discover = async (number = 1, pasted?: string) => {
    const operation = begin()
    setPhase('discovering')
    setDiscoveryFailed(false)
    invalidate()
    try {
      const result = await modelProvidersAPI.discoverModels(
        provider,
        {
          api_key: pasted ?? key,
          base_url: url.trim(),
          region: region.trim(),
        },
        number,
        operation.signal,
      )
      if (operation.current()) {
        // A pasted credential starts a new source in this same event. A
        // refresh of the current source must keep manual exclusions and edits.
        const seen = pasted === undefined ? discoveredNames : new Set<string>()
        setSelected((current) => {
          const next = new Map(current)
          for (const model of result.items) {
            if (next.size >= 100) break
            const name = model.model_name
            if (!seen.has(name) && !customModels.has(name) && !next.has(name))
              next.set(name, model)
          }
          return next
        })
        setDiscoveredNames(
          new Set([...seen, ...result.items.map((model) => model.model_name)]),
        )
        setPage(result)
      }
    } catch {
      if (operation.current()) {
        setPage(undefined)
        setDiscoveryFailed(true)
      }
    } finally {
      if (operation.current()) setPhase('idle')
    }
  }
  // A key recognised in the provider catalog arrives with the form: look for
  // its models at once instead of asking for another click.
  const discoverInitial = useEffectEvent(() => {
    if (initialKey && !prior && !gateway && (!requiresUrl || url.trim()))
      void discover(1, initialKey)
  })
  useEffect(() => {
    // Do not start a request for a discarded StrictMode mount.
    const token = generation.current
    queueMicrotask(() => {
      if (token === generation.current) discoverInitial()
    })
  }, [])
  const candidate = (): ConnectionCandidate => ({
    api_key: key,
    base_url: url.trim(),
    region: region.trim(),
    model_ids: [],
    custom_models: [...selected.values()].map(discoveredModelRegistration),
  })
  const verify = async () => {
    if (pending || !canVerify || !selected.size) return
    const operation = begin()
    setPhase('verifying')
    invalidate()
    try {
      const receipt = await modelProvidersAPI.verifyConnection(
        provider,
        candidate(),
        operation.signal,
      )
      if (operation.current()) {
        setVerified(true)
        setChecks(receipt.results)
      }
    } catch (error) {
      if (operation.current()) {
        setFailure(probeTimedOut(error) ? 'timeout' : 'verify')
        setChecks(failedProbes(error, candidate()))
      }
    } finally {
      if (operation.current()) setPhase('idle')
    }
  }
  const save = async (stage = false) => {
    if (pending || !canVerify || !selected.size || !verified) return
    if (stage && onStage) {
      onStage(
        { instance_name: name.trim(), ...candidate() },
        { page, customModels, edits, discoveredNames },
      )
      close()
      return
    }
    if (!name.trim() || stageOnly) return
    const operation = begin()
    setPhase('saving')
    setFailure(undefined)
    // Clear the variable captured by the mutation's operation once it settles.
    let payload: InstanceInput | undefined = {
      instance_name: name.trim(),
      ...candidate(),
    }
    try {
      const created = await mutation.mutateAsync(async (isCurrent) => {
        if (!isCurrent() || !operation.current())
          throw new DOMException('Aborted', 'AbortError')
        return modelProvidersAPI.createInstance(
          provider,
          payload!,
          operation.signal,
        )
      })
      if (operation.current()) (onSaved ?? close)(created)
    } catch (error) {
      if (operation.current()) {
        setChecks(failedProbes(error, candidate()))
        setFailure(probeTimedOut(error) ? 'timeout' : 'save')
        setVerified(false)
      }
    } finally {
      payload = undefined
      if (operation.current()) setPhase('idle')
    }
  }
  return (
    <Dialog open onOpenChange={(open) => !open && !pending && close()}>
      <DialogContent
        size="md"
        placement="side"
        modal
        closeOnOverlayClick={false}
      >
        <ModelConfigurationHeader
          provider={provider}
          title={t('settings.models.discovery.title', { provider })}
          description={t('settings.models.discovery.description')}
        />
        <div
          ref={scrollArea}
          className="flex min-h-0 flex-1 flex-col gap-space-base overflow-auto px-space-lg pb-space-lg"
        >
          <fieldset disabled={pending} className="grid gap-space-sm">
            {officialAimlapi && !key && !pending && (
              <AimlapiAuthorization
                onKey={(value) => {
                  credentialsChanged(setKey, value)
                  setConnected(true)
                }}
              />
            )}
            {connected && (
              <output className="text-sm text-fg-muted">
                {t('settings.models.aimlapi.ready')}
              </output>
            )}
            <Label htmlFor="discovery-key">
              {t('settings.models.instances.credential')}
              {requiresKey && (
                <span aria-hidden className="ml-space-xs text-danger-fg">
                  *
                </span>
              )}
            </Label>
            <Input
              id="discovery-key"
              className="bg-sunken"
              type="password"
              required={requiresKey}
              placeholder={
                provider === 'FunASR'
                  ? t('settings.models.localModel.keyHint')
                  : undefined
              }
              autoComplete="new-password"
              value={key}
              onChange={(event) =>
                credentialsChanged(setKey, event.target.value)
              }
              onPaste={(event) => {
                // A pasted key is all discovery needs: look right away.
                const text = event.clipboardData.getData('text').trim()
                if (!text || key || gateway || (requiresUrl && !url.trim()))
                  return
                event.preventDefault()
                credentialsChanged(setKey, text)
                void discover(1, text)
              }}
            />
            <Label htmlFor="discovery-url">
              {t('settings.models.instances.baseUrl')}
              {requiresUrl && (
                <span aria-hidden className="ml-space-xs text-danger-fg">
                  *
                </span>
              )}
            </Label>
            <Input
              id="discovery-url"
              className="bg-sunken"
              required={requiresUrl}
              aria-describedby={gateway ? 'gateway-url-hint' : undefined}
              value={url}
              onChange={(event) =>
                credentialsChanged(setUrl, event.target.value)
              }
            />
            {aimlapi ? (
              !officialAimlapi && (
                <p className="text-xs text-fg-muted">
                  {t('settings.models.aimlapi.custom')}
                </p>
              )
            ) : gateway ? (
              <p id="gateway-url-hint" className="text-xs text-fg-muted">
                {t('settings.models.discovery.gatewayHint')}
              </p>
            ) : (
              <>
                <Label htmlFor="discovery-region">
                  {t('settings.models.instances.region')}
                </Label>
                <Input
                  id="discovery-region"
                  value={region}
                  onChange={(event) =>
                    credentialsChanged(setRegion, event.target.value)
                  }
                />
              </>
            )}
            <Label htmlFor="discovery-instance-name">
              {t('settings.models.instances.name')}
              {!stageOnly && (
                <span aria-hidden className="ml-space-xs text-danger-fg">
                  *
                </span>
              )}
            </Label>
            <Input
              id="discovery-instance-name"
              className="bg-sunken"
              required={!stageOnly}
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                invalidate()
              }}
            />
            {(!stageOnly || (configureManually && !gateway)) && (
              <div className="flex flex-wrap items-center justify-between gap-space-xs">
                {!stageOnly && (
                  <SaveConnectionDraft
                    provider={provider}
                    name={name.trim()}
                    onSaved={onSaved ?? close}
                  />
                )}
                {configureManually && !gateway && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={configureManually}
                    disabled={pending}
                  >
                    {t('settings.models.discovery.manual')}
                  </Button>
                )}
              </div>
            )}
            <Button
              type="button"
              variant="outline"
              disabled={!ready}
              onClick={() => void discover()}
            >
              {t('settings.models.discovery.find')}
            </Button>
          </fieldset>
          {(page ||
            selected.size > 0 ||
            customModels.size > 0 ||
            discoveredNames.size > 0) && (
            <DiscoverySelection
              selected={selected}
              pending={pending}
              changeSelection={(selection) => {
                setSelected(selection)
                invalidate()
              }}
            />
          )}
          {phase === 'discovering' ? (
            <PageLoadingState
              compact
              title={t('settings.models.discovery.loading')}
              description={null}
            />
          ) : discoveryFailed ? (
            <PageErrorState
              compact
              title={t('settings.models.discovery.failed')}
              description={null}
              retryLabel={t('common.retry')}
              onRetry={() => void discover()}
            />
          ) : page && !page.total ? (
            <PageEmptyState
              compact
              title={t('settings.models.discovery.empty')}
            />
          ) : page ? (
            <DiscoveredModelPicker
              provider={provider}
              edit={(model) => {
                setEdits((current) =>
                  new Map(current).set(model.model_name, model),
                )
                if (selected.has(model.model_name)) {
                  setSelected((current) =>
                    new Map(current).set(model.model_name, model),
                  )
                  invalidate()
                }
              }}
              page={{
                ...page,
                items: page.items
                  .filter((model) => !customModels.has(model.model_name))
                  .map((model) => ({
                    ...model,
                    ...edits.get(model.model_name),
                  })),
              }}
              selected={selected}
              pending={pending}
              changeSelection={(selection) => {
                setSelected(selection)
                invalidate()
              }}
              changePage={(number) => void discover(number)}
            />
          ) : null}
          <CustomModelDrafts
            provider={provider}
            models={customModels}
            selected={selected}
            pending={pending}
            existingNames={
              new Set([...discoveredNames, ...customModels.keys()])
            }
            add={(model) => {
              if (selected.size >= 100) throw Error('selection-full')
              setCustomModels((current) =>
                new Map(current).set(model.model_name, model),
              )
              setSelected((current) =>
                new Map(current).set(model.model_name, model),
              )
              invalidate()
            }}
            changeSelection={(selection) => {
              setSelected(selection)
              invalidate()
            }}
          />
          <VerificationResults
            selected={[...selected.values()]}
            checks={checks}
            verified={verified}
            failure={failure}
          />
        </div>
        <DialogFooter className="flex-wrap max-sm:grid max-sm:grid-cols-2 max-sm:[&>button]:h-auto max-sm:[&>button]:min-h-10 max-sm:[&>button]:whitespace-normal">
          <Button variant="outline" onClick={close} disabled={pending}>
            {t('common.cancel')}
          </Button>
          <Button
            variant={verified ? 'outline' : 'default'}
            onClick={() => void verify()}
            disabled={!canVerify || !selected.size}
            aria-disabled={pending || !canVerify || !selected.size}
            aria-busy={phase === 'verifying'}
            className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
          >
            {phase === 'verifying' && (
              <LoaderCircle aria-hidden className="size-icon-sm animate-spin" />
            )}
            {t('settings.models.connection.validate')}
          </Button>
          {onStage && (
            <Button
              variant={stageOnly ? 'default' : 'outline'}
              onClick={() => void save(true)}
              disabled={pending || !canVerify || !selected.size || !verified}
            >
              {t(
                staged
                  ? 'settings.models.batch.apply'
                  : 'settings.models.batch.stage',
              )}
            </Button>
          )}
          {!stageOnly && (
            <Button
              variant={verified ? 'default' : 'outline'}
              onClick={() => void save()}
              disabled={
                pending ||
                !canVerify ||
                !name.trim() ||
                !selected.size ||
                !verified
              }
              loading={phase === 'saving'}
            >
              {t('common.save')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
