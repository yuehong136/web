import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { modelProvidersAPI } from '@/api/llm-providers'
import type { TenantModel } from '@/api/llm-provider-types'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useModelProviderMutation } from '@/hooks/use-model-provider-mutation'
import {
  tenantModelsQueryOptions,
  useCatalogModels,
} from '@/hooks/use-model-provider-request'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { InstanceModelEditor } from './instance-model-editor'

export function InstanceModelForm({
  provider,
  instance,
  region = '',
  trigger,
  model,
}: {
  provider: string
  instance: string
  /** The connection's region, which selects the catalog a new model is offered from. */
  region?: string
  trigger: ReactElement
  model?: TenantModel
}) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const mutation = useModelProviderMutation()
  const [open, setOpen] = useState(false)
  // A new model is offered from the provider's catalog, less what the connection already has.
  const adding = open && !model
  const catalog = useCatalogModels(provider, region, adding)
  const registered = useQuery({
    ...tenantModelsQueryOptions(),
    enabled: adding,
  })
  const taken = new Set(
    (registered.data ?? [])
      .filter((row) => row.instance_id === instance)
      .map((row) => row.name),
  )
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !mutation.isPending && setOpen(next)}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent size="md" modal={!!model}>
        <DialogHeader>
          <DialogTitle>
            {t(
              model
                ? 'settings.models.instances.editModelTypes'
                : 'settings.models.instances.addModel',
            )}
          </DialogTitle>
        </DialogHeader>
        <InstanceModelEditor
          provider={provider}
          model={model}
          candidates={
            model
              ? undefined
              : (catalog.data ?? []).filter((item) => !taken.has(item.name))
          }
          existingNames={taken}
          pending={mutation.isPending}
          submitLabel={t('common.save')}
          onCancel={() => setOpen(false)}
          onSubmit={async (input) => {
            await mutation.mutateAsync(async (isCurrent) => {
              if (!model)
                return modelProvidersAPI.addModel(provider, instance, input)
              const saved = await modelProvidersAPI.editModel(
                provider,
                instance,
                model.id,
                input,
              )
              // The inventory drives all instances. Apply only the confirmed
              // fields while the mutation refreshes inventory and defaults.
              const sameRegistration = (row: TenantModel) =>
                row.id === model.id &&
                row.name === model.name &&
                row.instance_id === model.instance_id &&
                row.provider_name === provider &&
                row.provider_id === model.provider_id &&
                row.tenant_id === model.tenant_id
              if (isCurrent() && sameRegistration(saved)) {
                client.setQueryData(
                  tenantModelsQueryOptions().queryKey,
                  (rows) => {
                    if (!rows?.some(sameRegistration)) return
                    return rows.map((row) =>
                      sameRegistration(row)
                        ? {
                            ...row,
                            model_types: saved.model_types,
                            max_tokens: saved.max_tokens,
                            is_tools: saved.is_tools,
                            extra: saved.extra ?? row.extra,
                          }
                        : row,
                    )
                  },
                )
              }
              return saved
            })
            setOpen(false)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}
