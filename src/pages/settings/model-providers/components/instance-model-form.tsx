import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { modelProvidersAPI } from '@/api/llm-providers'
import type { TenantModel } from '@/api/llm-provider-types'
import { useModelProviderMutation } from '@/hooks/use-model-provider-request'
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
  trigger,
  model,
}: {
  provider: string
  instance: string
  trigger: ReactElement
  model?: TenantModel
}) {
  const { t } = useTranslation()
  const mutation = useModelProviderMutation()
  const [open, setOpen] = useState(false)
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
          model={model}
          pending={mutation.isPending}
          submitLabel={t('common.save')}
          onCancel={() => setOpen(false)}
          onSubmit={async (input) => {
            await mutation.mutateAsync(() =>
              model
                ? modelProvidersAPI.editModelTypes(
                    provider,
                    instance,
                    model.name,
                    input.model_types,
                  )
                : modelProvidersAPI.addModel(provider, instance, input),
            )
            setOpen(false)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}
