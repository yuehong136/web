import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ExternalLink, Plus, TriangleAlert } from 'lucide-react'
import { modelProvidersAPI } from '@/api/llm-providers'
import type { ModelDefault, TenantModel } from '@/api/llm-provider-types'
import { modelCapabilityKind } from '@/components/models/model-capabilities'
import { PageErrorState, PageLoadingState } from '@/components/patterns'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useModelProviderMutation } from '@/hooks/use-model-provider-mutation'
import { useProviderInstances } from '@/hooks/use-model-provider-request'
import { getCurrentLanguage } from '@/locales/i18n'
import { providerLinks } from '../constants'
import type { ConnectionBatch } from './use-connection-batch'
import { ConnectionRow } from './connection-row'
import { ModelMutationError } from './model-mutation-error'
import {
  modelsTone,
  providerModelStatus,
  type GatewayIndex,
} from './provider-health'
import { ProviderModels } from './provider-models'

/**
 * One connected provider: who it is and what it is the default for, anything
 * that needs attention, its connections, and its models.
 */
export function ProviderDetail({
  batch,
  name,
  urls,
  models,
  modelsFailed,
  defaults,
  index,
  gatewayDefault,
  editing,
  onEditingChange,
  onAddConnection,
  onRemoved,
}: {
  batch?: ConnectionBatch
  gatewayDefault?: boolean
  urls?: Record<string, string>
  name: string
  /** This provider's models; undefined while the inventory loads. */
  models: TenantModel[] | undefined
  modelsFailed: boolean
  defaults: ModelDefault[]
  index: GatewayIndex
  /** Opens the connect dialog for this provider. */
  onAddConnection: () => void
  editing: string | null
  onEditingChange: (id: string | null) => void
  /** Called after the provider was deleted. */
  onRemoved: () => void
}) {
  const { t } = useTranslation()
  const instances = useProviderInstances(name)
  const mutation = useModelProviderMutation()
  const [removing, setRemoving] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)
  const list = (items: string[]) =>
    new Intl.ListFormat(getCurrentLanguage(), { type: 'conjunction' }).format(
      items,
    )
  const defaultFor = [
    ...new Set(
      defaults
        .filter((row) => row.enable && row.model_provider === name)
        .map((row) => modelCapabilityKind(row.model_type))
        .filter((kind) => kind !== null),
    ),
  ].map((kind) => t(`common.modelPicker.capabilities.${kind}`))
  const facts = [
    instances.isSuccess
      ? t('settings.models.connections', { count: instances.data.length })
      : null,
    models ? t('settings.models.modelCount', { count: models.length }) : null,
    defaultFor.length
      ? t('settings.models.defaultFor', { list: list(defaultFor) })
      : null,
  ].filter(Boolean)
  // The first connection with a model whose upstream fails, and why.
  const trouble = (instances.data ?? [])
    .filter((instance) => instance.status === 'active')
    .map((instance) => {
      const failing = (models ?? [])
        .filter((model) => model.instance_id === instance.id)
        .map((model) => providerModelStatus(t, model, index.get(model.id)))
        .filter((status) => status.tone === 'danger')
      return failing.length ? { instance, failing } : null
    })
    .find((item) => item !== null)
  const { website, docs } = providerLinks(name)
  return (
    <article
      aria-label={name}
      data-slot="provider-detail"
      className="flex min-w-0 flex-col gap-space-lg"
    >
      <header className="flex flex-wrap items-center gap-space-md">
        <ProviderLogo provider={name} size="lg" />
        <div className="flex min-w-0 flex-1 basis-48 flex-col">
          <div className="flex min-w-0 items-center gap-space-2xs">
            <h2 className="truncate text-base font-semibold text-fg">{name}</h2>
            {website && (
              <Button asChild variant="ghost" size="icon-sm">
                <a
                  href={website}
                  target="_blank"
                  rel="noreferrer noopener"
                  title={t('settings.models.workspace.website', { name })}
                  aria-label={t('settings.models.workspace.website', { name })}
                >
                  <ExternalLink aria-hidden className="size-icon-sm" />
                </a>
              </Button>
            )}
          </div>
          <p className="text-xs text-fg-muted tabular-nums">
            {facts.join(' · ')}
          </p>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-space-sm">
          {docs && docs !== website ? (
            <Button asChild variant="ghost" size="sm">
              <a href={docs} target="_blank" rel="noreferrer noopener">
                {t('settings.models.workspace.docs')}
                <ExternalLink aria-hidden className="size-icon-xs" />
              </a>
            </Button>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Plus aria-hidden className="size-icon-sm" />}
            disabled={batch?.saving || (editing !== null && !!batch?.active)}
            onClick={onAddConnection}
          >
            {t('settings.models.workspace.addConnection')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={batch?.active || batch?.saving}
            className="text-danger-fg"
            onClick={() => {
              setFailure(null)
              setRemoving(true)
            }}
          >
            {t('common.delete')}
          </Button>
        </div>
      </header>

      {trouble ? (
        <div
          role="alert"
          className="flex flex-wrap items-start gap-space-sm rounded-radius-lg border border-danger-line bg-danger-soft px-space-md py-space-sm"
        >
          <TriangleAlert
            aria-hidden
            className="mt-space-2xs size-icon-sm shrink-0 text-danger-fg"
          />
          <div className="flex min-w-0 flex-1 basis-60 flex-col">
            <p className="text-sm font-medium text-fg">
              {t('settings.models.workspace.trouble', {
                name:
                  trouble.instance.instance_name === 'default'
                    ? t('common.modelPicker.defaultConnection')
                    : trouble.instance.instance_name,
                count: trouble.failing.length,
                reason: trouble.failing[0].label,
              })}
            </p>
            {trouble.failing[0].detail ? (
              <p className="text-xs text-fg-muted">
                {trouble.failing[0].detail}
              </p>
            ) : null}
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onEditingChange(trouble.instance.id)}
          >
            {t('settings.models.workspace.editConnection')}
          </Button>
        </div>
      ) : null}

      <section
        aria-label={t('settings.models.workspace.connections')}
        className="flex min-w-0 flex-col gap-space-sm"
      >
        <div className="flex flex-wrap items-baseline gap-x-space-sm">
          <h3 className="text-sm font-semibold text-fg">
            {t('settings.models.workspace.connections')}
          </h3>
          <p className="text-xs text-fg-subtle">
            {t('settings.models.workspace.connectionsHint')}
          </p>
        </div>
        {instances.isPending ? (
          <PageLoadingState
            title={t('common.loading')}
            description={null}
            compact
          />
        ) : instances.isError ? (
          <PageErrorState
            title={t('settings.models.defaultsModelsFailed')}
            description={null}
            onRetry={() => void instances.refetch()}
            compact
          />
        ) : (
          <ul className="rounded-radius-xl border border-line-subtle bg-raised">
            {instances.data.map((instance) => {
              const owned = models?.filter(
                (model) => model.instance_id === instance.id,
              )
              return (
                <ConnectionRow
                  urls={urls}
                  gatewayDefault={gatewayDefault}
                  batch={batch}
                  key={
                    instance.id +
                    (editing === instance.id ? ':open' : ':closed')
                  }
                  instance={instance}
                  modelCount={owned?.length}
                  mayProbeImage={owned?.some(
                    (model) =>
                      model.status === 'active' &&
                      model.model_types.includes('image_generation'),
                  )}
                  tone={owned ? modelsTone(t, owned, index) : 'neutral'}
                  editing={editing === instance.id}
                  onEditingChange={(open) =>
                    onEditingChange(open ? instance.id : null)
                  }
                />
              )
            })}
          </ul>
        )}
      </section>

      {modelsFailed ? (
        <PageErrorState
          title={t('settings.models.defaultsModelsFailed')}
          description={null}
          compact
        />
      ) : models ? (
        <ProviderModels
          provider={name}
          models={models}
          defaults={defaults}
          index={index}
        />
      ) : (
        <PageLoadingState
          title={t('common.loading')}
          description={null}
          compact
        />
      )}

      {!removing && failure !== null ? (
        <ModelMutationError error={failure} />
      ) : null}
      <ConfirmDialog
        variant="destructive"
        open={removing}
        onOpenChange={(open) => !mutation.isPending && setRemoving(open)}
        title={t('common.delete')}
        description={
          <div className="space-y-space-sm">
            <span className="block">
              {t('settings.models.instances.deleteConfirm', { name })}
            </span>
            {failure !== null ? <ModelMutationError error={failure} /> : null}
          </div>
        }
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        pending={mutation.isPending}
        onConfirm={() => {
          setFailure(null)
          mutation.mutate(() => modelProvidersAPI.deleteProvider(name), {
            onSuccess: () => {
              setRemoving(false)
              onRemoved()
            },
            onError: (error) => setFailure(error),
          })
        }}
      />
    </article>
  )
}
