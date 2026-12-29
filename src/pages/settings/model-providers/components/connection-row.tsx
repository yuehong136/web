import { probeTimedOut } from '@/api/provider-verification'
import { stepFunEndpointError } from './instance-payload'
import { invalidInstanceName } from './connection-batch'
import type { ConnectionBatch } from './use-connection-batch'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { KeyRound, MapPin } from 'lucide-react'
import { APIError } from '@/api/client'
import { modelProvidersAPI } from '@/api/llm-providers'
import type { ModelInstance } from '@/api/llm-provider-types'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { useModelProviderMutation } from '@/hooks/use-model-provider-mutation'
import {
  StatusLight,
  type StatusTone,
} from '@/pages/settings/model-gateway/components/models/model-status'
import { ProviderBalance } from './provider-balance'
import {
  ProviderRegionField,
  ProviderRegionName,
} from './provider-region-field'
import { ProviderTasks } from './provider-tasks'
import { ConnectionModels } from './connection-models'
import { InstanceModelForm } from './instance-model-form'
import { ModelMutationError } from './model-mutation-error'
import {
  createSettingsEdit,
  refreshSettingsEdit,
  settingsChange,
} from './instance-settings'
import {
  CredentialField,
  InstanceSettingsFields,
  VoiceIdField,
} from './instance-settings-fields'

/**
 * One connection of a provider: an address and a credential. The row shows
 * what the server knows about it and edits it in place; its models live in
 * the provider's model table.
 */
export function ConnectionRow({
  batch,
  instance,
  urls,
  gatewayDefault,
  modelCount,
  mayProbeImage,
  tone,
  editing,
  onEditingChange,
}: {
  batch?: ConnectionBatch
  gatewayDefault?: boolean
  urls?: Record<string, string>
  instance: ModelInstance
  /** Models registered on this connection; undefined while they load. */
  modelCount: number | undefined
  mayProbeImage?: boolean
  /** Worst health among its models. */
  tone: StatusTone
  editing: boolean
  onEditingChange: (editing: boolean) => void
}) {
  const { t } = useTranslation()
  const nameInput = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!editing) return
    // Wait until the creation dialog has restored focus to its trigger.
    const frame = requestAnimationFrame(() => {
      nameInput.current?.focus({ preventScroll: true })
      nameInput.current?.scrollIntoView?.({ block: 'nearest' })
    })
    return () => cancelAnimationFrame(frame)
  }, [editing])
  const queued = batch?.entries.find(
    (entry) => entry.kind === 'update' && entry.id === instance.id,
  )
  const staged =
    editing && queued?.kind === 'update' ? queued.changes : undefined
  // Keep overrides separate so a background refresh cannot turn an untouched
  // server value into a write, even when reopening a staged update.
  const [nameOverride, setDraftName] = useState(staged?.instance_name)
  const draftName = nameOverride ?? instance.instance_name
  const [nameError, setNameError] = useState<
    'nameTaken' | 'invalidName' | null
  >(null)
  const check =
    useModelProviderMutation<
      Awaited<ReturnType<typeof modelProvidersAPI.verifyInstance>>
    >()
  const [previous, setPrevious] = useState(
    editing && queued?.kind === 'update' ? queued.original : instance,
  )
  const [edit, setEdit] = useState(() =>
    createSettingsEdit(previous, staged?.api_key),
  )
  const [key, setKey] = useState(
    edit.fields.length ? '' : (staged?.api_key ?? ''),
  )
  const [voiceId, setVoiceId] = useState('')
  const [urlOverride, setBaseUrl] = useState(staged?.base_url)
  const [regionOverride, setRegion] = useState(staged?.region)
  const baseUrl = urlOverride ?? instance.base_url
  const region = regionOverride ?? instance.region
  const [activate, setActivate] = useState(staged?.status === 'active')
  const [clear, setClear] = useState(!!staged?.clear_api_key)
  if (previous !== instance) {
    setPrevious(instance)
    const refreshed = refreshSettingsEdit(previous, instance, edit)
    setEdit(refreshed.edit)
    if (refreshed.targetChanged) {
      setKey('')
      setVoiceId('')
      setClear(false)
    }
  }
  const [failure, setFailure] = useState<unknown>(null)
  const [removing, setRemoving] = useState(false)
  const mutation = useModelProviderMutation()
  const perform = (operation: () => Promise<unknown>, done?: () => void) => {
    setFailure(null)
    check.reset()
    mutation.mutate(operation, {
      onSuccess: done,
      onError: (error) => setFailure(error),
    })
  }
  const kling = instance.provider_name === 'Kling'
  const mistral = instance.provider_name === 'Mistral'
  const stepFun = instance.provider_name === 'StepFun'
  const soMark = instance.provider_name === 'SoMark'
  const changedEndpoint = (baseUrl ?? '').trim() !== (instance.base_url ?? '')
  const settings = settingsChange(instance, edit, changedEndpoint)
  const parser = ['PaddleOCR', 'OpenDataLoader', 'MinerU'].includes(
    instance.provider_name,
  )
  const needsKey =
    !!settings.error ||
    (!key.trim() &&
      (((mistral || stepFun || (soMark && instance.has_api_key && !clear)) &&
        changedEndpoint) ||
        (stepFun && region !== instance.region)))
  const targetError =
    stepFun &&
    (changedEndpoint || region !== instance.region) &&
    stepFunEndpointError(baseUrl.trim(), region)
  const google = instance.provider_name === 'Google Cloud'
  const regional =
    stepFun ||
    instance.provider_name === 'HuaweiCloud' ||
    instance.provider_name === 'Tencent Hunyuan'
  const active = instance.status === 'active'
  const name =
    instance.instance_name === 'default'
      ? t('common.modelPicker.defaultConnection')
      : instance.instance_name
  const toggleEditing = () => {
    check.reset()
    onEditingChange(!editing)
  }
  const submit = (stage: boolean) => {
    if (mutation.isPending || needsKey || targetError) return
    const nextName = draftName.trim()
    if (invalidInstanceName(nextName)) {
      setNameError('invalidName')
      nameInput.current?.focus()
      return
    }
    const nextRegion = google ? region.trim() : region
    const nextKey =
      mistral && voiceId.trim() && !key.trimStart().startsWith('{')
        ? JSON.stringify({ api_key: key.trim(), voice_id: voiceId.trim() })
        : google
          ? key.trim()
          : key
    const changes = {
      ...(!active && activate && { status: 'active' as const }),
      ...(nameOverride !== undefined &&
        nextName !== instance.instance_name && {
          instance_name: nextName,
        }),
      ...(!google &&
        urlOverride !== undefined &&
        urlOverride !== instance.base_url && { base_url: urlOverride }),
      ...(regionOverride !== undefined &&
        nextRegion !== instance.region && { region: nextRegion }),
      ...(key.trim() && { api_key: nextKey }),
      ...(settings.credential && { api_key: settings.credential }),
      ...(settings.resetBaseUrl && { base_url: '' }),
      ...(!google && clear && { clear_api_key: true }),
    }
    if (stage && batch) {
      batch.stageEdit(instance, changes)
      onEditingChange(false)
      return
    }
    if (!Object.keys(changes).length) {
      toggleEditing()
      return
    }
    setFailure(null)
    setNameError(null)
    check.reset()
    mutation.mutate(
      () =>
        modelProvidersAPI.updateInstance(
          instance.provider_name,
          instance.id,
          changes,
        ),
      {
        onSuccess: () => {
          setKey('')
          setVoiceId('')
          setEdit(createSettingsEdit(instance))
          onEditingChange(false)
        },
        onError: (error) => {
          if (
            'instance_name' in changes &&
            error instanceof APIError &&
            error.status === 409
          ) {
            setNameError('nameTaken')
            nameInput.current?.focus()
          } else setFailure(error)
        },
      },
    )
  }
  return (
    <li
      data-slot="connection-row"
      className="flex min-w-0 flex-col gap-space-sm border-t border-line-subtle px-space-md py-space-sm first:border-t-0"
    >
      <div className="flex flex-wrap items-center gap-x-space-md gap-y-space-sm">
        <StatusLight tone={active ? tone : 'neutral'} />
        <div className="flex min-w-0 flex-1 basis-48 flex-col">
          <h4 className="truncate text-sm font-medium text-fg">{name}</h4>
          <p
            className="truncate font-mono text-xs text-fg-muted"
            title={instance.base_url}
          >
            {instance.base_url ||
              t('settings.models.instances.defaultEndpoint')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-space-md gap-y-space-2xs text-xs text-fg-muted tabular-nums">
          {instance.region ? (
            <span className="inline-flex items-center gap-space-2xs">
              <MapPin aria-hidden className="size-icon-xs" />
              <ProviderRegionName
                provider={instance.provider_name}
                region={instance.region}
              />
            </span>
          ) : null}
          <span className="inline-flex items-center gap-space-2xs">
            <KeyRound aria-hidden className="size-icon-xs" />
            {t(
              instance.has_api_key
                ? 'settings.models.instances.keySaved'
                : 'settings.models.instances.noKey',
            )}
          </span>
          {modelCount === undefined ? null : (
            <span>
              {t('settings.models.modelCount', { count: modelCount })}
            </span>
          )}
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-space-xs">
          <Switch
            aria-label={t('settings.models.instances.enabled', {
              name: instance.instance_name,
            })}
            checked={active}
            disabled={
              mutation.isPending ||
              check.isPending ||
              editing ||
              !!queued ||
              batch?.saving
            }
            onCheckedChange={(next) =>
              perform(() =>
                modelProvidersAPI.updateInstance(
                  instance.provider_name,
                  instance.id,
                  { status: next ? 'active' : 'inactive' },
                ),
              )
            }
          />
          {!editing && active && modelCount !== undefined && modelCount > 0 && (
            <Button
              size="sm"
              variant="ghost"
              disabled={mutation.isPending}
              loading={check.isPending}
              onClick={() =>
                check.mutate(() =>
                  modelProvidersAPI.verifyInstance(
                    instance.provider_name,
                    instance.id,
                  ),
                )
              }
            >
              {t('settings.models.connection.validate')}
            </Button>
          )}
          <ConnectionModels
            instance={instance}
            gatewayDefault={gatewayDefault}
            disabled={editing || mutation.isPending || check.isPending}
          />
          <InstanceModelForm
            provider={instance.provider_name}
            instance={instance.id}
            region={instance.region}
            trigger={
              <Button size="sm" variant="ghost">
                {t('settings.models.instances.addModel')}
              </Button>
            }
          />
          <Button
            size="sm"
            variant="ghost"
            disabled={mutation.isPending || check.isPending || batch?.saving}
            aria-expanded={editing}
            onClick={toggleEditing}
          >
            {t('common.edit')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={
              mutation.isPending || check.isPending || !!queued || batch?.saving
            }
            className="text-danger-fg"
            onClick={() => {
              setFailure(null)
              setRemoving(true)
            }}
          >
            {t('common.delete')}
          </Button>
        </div>
      </div>
      {!editing && active && instance.supports_balance && (
        <ProviderBalance instance={instance} />
      )}
      {!editing && active && instance.provider_name === 'GiteeAI' && (
        <ProviderTasks instance={instance} />
      )}
      {!editing && active && kling && (
        <p className="text-xs text-fg-muted">
          {t('settings.models.connection.klingProbe')}
        </p>
      )}
      {!editing && active && !kling && mayProbeImage && (
        <p className="text-xs text-fg-muted">
          {t('settings.models.connection.instanceImageProbe')}
        </p>
      )}
      {!editing && active && check.isSuccess && (
        <output className="text-sm break-words text-fg">
          {t('settings.models.connection.verifiedModel', {
            name: check.data.model_name,
          })}
        </output>
      )}
      {!editing && active && check.isError && (
        <p role="alert" className="text-sm text-danger-fg">
          {t(
            probeTimedOut(check.error)
              ? 'settings.models.connection.probe.timeout'
              : 'settings.models.connection.invalid',
          )}
        </p>
      )}
      {editing ? (
        <form
          className="grid gap-space-sm rounded-radius-lg bg-sunken p-space-md sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault()
            submit(!!batch?.active)
          }}
        >
          {!active && (
            <Label
              htmlFor={`activate-${instance.id}`}
              className="flex items-center gap-space-sm text-sm text-fg sm:col-span-2"
            >
              <Checkbox
                id={`activate-${instance.id}`}
                checked={activate}
                onCheckedChange={setActivate}
              />
              {t('settings.models.instances.enabled', {
                name: instance.instance_name,
              })}
            </Label>
          )}
          <div className="sm:col-span-2">
            <Input
              ref={nameInput}
              id={`name-${instance.id}`}
              autoComplete="new-password"
              label={t('settings.models.instances.name')}
              maxLength={128}
              required
              onKeyDown={(event) => {
                if (event.key === 'Escape' && !event.nativeEvent.isComposing)
                  toggleEditing()
              }}
              value={draftName}
              error={
                nameError
                  ? t(`settings.models.instances.${nameError}`)
                  : undefined
              }
              onChange={(event) => {
                setDraftName(event.target.value)
                setNameError(null)
              }}
            />
          </div>
          {edit.fields.length > 0 ? (
            <>
              {!clear && (
                <InstanceSettingsFields
                  instance={instance}
                  edit={edit}
                  onChange={setEdit}
                  error={settings.error}
                />
              )}
              {parser && instance.has_api_key && (
                <Label
                  htmlFor={`clear-${instance.id}`}
                  className="flex items-center gap-space-sm text-sm text-fg-muted sm:col-span-2"
                >
                  <Checkbox
                    id={`clear-${instance.id}`}
                    checked={clear}
                    disabled={!!settings.credential || !!settings.error}
                    onCheckedChange={(value) => setClear(value === true)}
                  />
                  {t('settings.models.form.clearOptions')}
                </Label>
              )}
            </>
          ) : (
            <CredentialField
              instance={instance}
              credential={key}
              setKey={setKey}
              setVoiceId={setVoiceId}
              needsKey={needsKey}
              clear={clear}
              setClear={setClear}
            />
          )}
          {mistral && !key.trimStart().startsWith('{') && (
            <VoiceIdField
              id={instance.id}
              value={voiceId}
              disabled={clear || !key.trim()}
              onChange={setVoiceId}
            />
          )}
          {!google && !kling && !parser && (
            <div className="flex flex-col gap-space-xs">
              <Label htmlFor={`url-${instance.id}`}>
                {t('settings.models.instances.baseUrl')}
              </Label>
              <Input
                id={`url-${instance.id}`}
                autoComplete="new-password"
                value={baseUrl}
                onChange={(event) => {
                  if (stepFun || soMark) setKey('')
                  setBaseUrl(event.target.value)
                }}
              />
            </div>
          )}
          {regional && (
            <div className="flex flex-col gap-space-xs">
              <ProviderRegionField
                urls={urls}
                baseUrl={baseUrl}
                id={`region-${instance.id}`}
                provider={instance.provider_name}
                value={region}
                onChange={(next) => {
                  if (stepFun) setKey('')
                  setRegion(next)
                }}
              />
            </div>
          )}
          {!kling && !regional && !parser && (
            <div className="flex flex-col gap-space-xs">
              <Label htmlFor={`region-${instance.id}`}>
                {t(
                  google
                    ? 'settings.models.form.region'
                    : 'settings.models.instances.region',
                )}
              </Label>
              <Input
                id={`region-${instance.id}`}
                aria-describedby={
                  google ? `location-hint-${instance.id}` : undefined
                }
                required={google}
                value={region}
                onChange={(event) => setRegion(event.target.value)}
              />
              {google && (
                <p
                  id={`location-hint-${instance.id}`}
                  className="text-xs text-fg-muted"
                >
                  {t('settings.models.form.vertexRegionHint')}
                </p>
              )}
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-space-sm sm:col-span-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={mutation.isPending}
              onClick={toggleEditing}
            >
              {t('common.cancel')}
            </Button>
            {batch && !batch.active && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={mutation.isPending || needsKey || !!targetError}
                onClick={() => submit(true)}
              >
                {t('settings.models.batch.stage')}
              </Button>
            )}
            <Button
              type="submit"
              size="sm"
              disabled={needsKey || !!targetError}
              loading={mutation.isPending}
            >
              {t(
                batch?.active
                  ? queued
                    ? 'settings.models.batch.apply'
                    : 'settings.models.batch.stage'
                  : 'common.save',
              )}
            </Button>
          </div>
        </form>
      ) : null}
      {!removing && failure !== null ? (
        <ModelMutationError error={failure} />
      ) : null}
      <ConfirmDialog
        variant="destructive"
        open={removing}
        onOpenChange={(open) =>
          !open && !mutation.isPending && setRemoving(false)
        }
        title={t('common.delete')}
        description={
          <div className="space-y-space-sm">
            <span className="block">
              {t('settings.models.instances.deleteConfirm', { name })}
            </span>
            {failure !== null ? <ModelMutationError error={failure} /> : null}
          </div>
        }
        cancelLabel={t('common.cancel')}
        confirmLabel={t('common.delete')}
        pending={mutation.isPending}
        onConfirm={() =>
          perform(
            () =>
              modelProvidersAPI.deleteInstance(
                instance.provider_name,
                instance.id,
              ),
            () => setRemoving(false),
          )
        }
      />
    </li>
  )
}
