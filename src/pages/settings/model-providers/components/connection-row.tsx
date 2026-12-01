import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { KeyRound, MapPin } from 'lucide-react'
import { modelProvidersAPI } from '@/api/llm-providers'
import type { ModelInstance } from '@/api/llm-provider-types'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { useModelProviderMutation } from '@/hooks/use-model-provider-request'
import {
  StatusLight,
  type StatusTone,
} from '@/pages/settings/model-gateway/components/models/model-status'
import { InstanceModelForm } from './instance-model-form'
import { ModelMutationError } from './model-mutation-error'

/**
 * One connection of a provider: an address and a credential. The row shows
 * what the server knows about it and edits it in place; its models live in
 * the provider's model table.
 */
export function ConnectionRow({
  instance,
  modelCount,
  tone,
  editing,
  onEditingChange,
}: {
  instance: ModelInstance
  /** Models registered on this connection; undefined while they load. */
  modelCount: number | undefined
  /** Worst health among its models. */
  tone: StatusTone
  editing: boolean
  onEditingChange: (editing: boolean) => void
}) {
  const { t } = useTranslation()
  const [addingModel, setAddingModel] = useState(false)
  const [key, setKey] = useState('')
  const [baseUrl, setBaseUrl] = useState(instance.base_url)
  const [region, setRegion] = useState(instance.region)
  const [clear, setClear] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)
  const [removing, setRemoving] = useState(false)
  const mutation = useModelProviderMutation()
  const perform = (operation: () => Promise<unknown>, done?: () => void) => {
    setFailure(null)
    mutation.mutate(operation, {
      onSuccess: done,
      onError: (error) => setFailure(error),
    })
  }
  const active = instance.status === 'active'
  const name =
    instance.instance_name === 'default'
      ? t('common.modelPicker.defaultConnection')
      : instance.instance_name
  const toggleEditing = () => {
    setKey('')
    setClear(false)
    setBaseUrl(instance.base_url)
    setRegion(instance.region)
    setFailure(null)
    onEditingChange(!editing)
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
              {instance.region}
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
        <div className="flex shrink-0 flex-wrap items-center gap-space-xs">
          <Switch
            aria-label={t('settings.models.instances.enabled', {
              name: instance.instance_name,
            })}
            checked={active}
            disabled={mutation.isPending}
            onCheckedChange={(next) =>
              perform(() =>
                modelProvidersAPI.updateInstance(
                  instance.provider_name,
                  instance.instance_name,
                  { status: next ? 'active' : 'inactive' },
                ),
              )
            }
          />
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setAddingModel(true)}
          >
            {t('settings.models.instances.addModel')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-expanded={editing}
            onClick={toggleEditing}
          >
            {t('common.edit')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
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
      {editing ? (
        <form
          className="grid gap-space-sm rounded-radius-lg bg-sunken p-space-md sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault()
            perform(
              () =>
                modelProvidersAPI.updateInstance(
                  instance.provider_name,
                  instance.instance_name,
                  {
                    api_key: key,
                    base_url: baseUrl,
                    region,
                    clear_api_key: clear,
                  },
                ),
              () => {
                setKey('')
                onEditingChange(false)
              },
            )
          }}
        >
          <div className="flex flex-col gap-space-xs sm:col-span-2">
            <Label htmlFor={`key-${instance.id}`}>
              {t('settings.models.instances.credential')}
            </Label>
            <Input
              id={`key-${instance.id}`}
              type="password"
              autoComplete="new-password"
              value={key}
              onChange={(event) => setKey(event.target.value)}
              placeholder={t('settings.models.localModel.editKeyHint')}
            />
            <label className="flex items-center gap-space-sm text-sm text-fg-muted">
              <Checkbox
                checked={clear}
                onCheckedChange={(checked) => setClear(checked === true)}
              />
              {t('settings.models.instances.clearKey')}
            </label>
          </div>
          <div className="flex flex-col gap-space-xs">
            <Label htmlFor={`url-${instance.id}`}>
              {t('settings.models.instances.baseUrl')}
            </Label>
            <Input
              id={`url-${instance.id}`}
              value={baseUrl}
              onChange={(event) => setBaseUrl(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-space-xs">
            <Label htmlFor={`region-${instance.id}`}>
              {t('settings.models.instances.region')}
            </Label>
            <Input
              id={`region-${instance.id}`}
              value={region}
              onChange={(event) => setRegion(event.target.value)}
            />
          </div>
          <div className="flex justify-end gap-space-sm sm:col-span-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={mutation.isPending}
              onClick={toggleEditing}
            >
              {t('common.cancel')}
            </Button>
            <Button type="submit" size="sm" loading={mutation.isPending}>
              {t('common.save')}
            </Button>
          </div>
        </form>
      ) : null}
      {!removing && failure !== null ? (
        <ModelMutationError error={failure} />
      ) : null}
      {addingModel ? (
        <InstanceModelForm
          provider={instance.provider_name}
          instance={instance.instance_name}
          close={() => setAddingModel(false)}
        />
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
                instance.instance_name,
              ),
            () => setRemoving(false),
          )
        }
      />
    </li>
  )
}
