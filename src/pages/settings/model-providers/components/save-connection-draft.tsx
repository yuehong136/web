import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { invalidInstanceName } from './connection-batch'
import { APIError } from '@/api/client'
import type { ModelInstance } from '@/api/llm-provider-types'
import { modelProvidersAPI } from '@/api/llm-providers'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useModelProviderMutation } from '@/hooks/use-model-provider-mutation'

/** Name reservation intentionally takes no connection credentials. */
export function SaveConnectionDraft({
  provider,
  name,
  onSaved,
}: {
  provider: string
  name: string
  onSaved: (created: ModelInstance) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const save = useModelProviderMutation<ModelInstance>()
  const invalid = !!name && invalidInstanceName(name)
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="self-start"
        disabled={!name || invalid || save.isPending}
        onClick={() => {
          save.reset()
          setOpen(true)
        }}
      >
        {t('settings.models.instances.saveDraft')}
      </Button>
      {invalid && (
        <p role="alert" className="text-sm text-danger-fg">
          {t('settings.models.instances.invalidName')}
        </p>
      )}
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        pending={save.isPending}
        title={t('settings.models.instances.saveDraft')}
        description={t('settings.models.instances.draftHint', { name })}
        onConfirm={() => {
          if (!save.isPending && name && !invalid)
            save.mutate(() => modelProvidersAPI.createDraft(provider, name), {
              onSuccess: (created) => onSaved(created),
            })
        }}
      >
        {save.isError && (
          <p role="alert" className="text-sm text-danger-fg">
            {t(
              save.error instanceof APIError && save.error.status === 409
                ? 'settings.models.instances.nameTaken'
                : 'settings.models.instances.failed',
            )}
          </p>
        )}
      </ConfirmDialog>
    </>
  )
}
