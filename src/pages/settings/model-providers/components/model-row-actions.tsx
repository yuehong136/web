import type { ProbeStatus } from './use-model-verification'
import { probeTimedOut } from '@/api/provider-verification'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CheckCircle2,
  CircleAlert,
  LoaderCircle,
  Clock3,
  MoreHorizontal,
  Pencil,
  Trash2,
} from 'lucide-react'
import { modelProvidersAPI } from '@/api/llm-providers'
import { useModelProviderMutation } from '@/hooks/use-model-provider-mutation'
import type { TenantModel } from '@/api/llm-provider-types'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { InstanceModelForm } from './instance-model-form'
import { Switch } from '@/components/ui/switch'

/** Put the probe beside its model so progress remains visible on narrow screens. */
export function ModelProbeStatus({
  status,
}: {
  status?: ProbeStatus | 'unknown'
}) {
  const { t } = useTranslation()
  if (!status || status === 'unknown') return null
  const [Icon, label, tone] = (
    {
      queued: [Clock3, t('settings.models.batchTest.queued'), 'text-fg-subtle'],
      checking: [
        LoaderCircle,
        t('settings.models.batchTest.checking'),
        'text-fg motion-safe:animate-spin',
      ],
      success: [
        CheckCircle2,
        t('settings.models.instances.probePassed'),
        'text-success-fg',
      ],
      fail: [
        CircleAlert,
        t('settings.models.instances.probeFailed'),
        'text-danger-fg',
      ],
    } as const
  )[status]
  return (
    <span className="shrink-0" title={label}>
      <Icon role="img" aria-label={label} className={`size-icon-sm ${tone}`} />
    </span>
  )
}

/**
 * The controls at the end of a model row: its switch, type editor and menu with the
 * model's opaque ID and the delete action.
 */
export function ModelRowActions({
  model,
  pending,
  onChecking,
  onToggle,
  onRemove,
}: {
  model: TenantModel
  pending: boolean
  onChecking?: (checking: boolean) => void
  onToggle: (active: boolean) => void
  onRemove: () => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const check = useModelProviderMutation()
  const disabled = pending || check.isPending
  const actions = t('common.modelPicker.actions', { name: model.name })
  return (
    <span className="flex items-center justify-end gap-space-xs">
      <Switch
        aria-label={t('settings.models.instances.enabled', {
          name: model.name,
        })}
        checked={model.status === 'active'}
        disabled={disabled}
        onCheckedChange={onToggle}
      />
      <InstanceModelForm
        provider={model.provider_name}
        instance={model.instance_id}
        model={model}
        trigger={
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={t('settings.models.instances.editModelTypes')}
            title={t('settings.models.instances.editModelTypes')}
            disabled={disabled}
          >
            <Pencil aria-hidden className="size-icon-sm" />
          </Button>
        }
      />
      <Popover
        open={open}
        onOpenChange={(next) => {
          if (next && !check.isPending) check.reset()
          setOpen(next)
        }}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            className="text-fg-subtle"
            aria-label={actions}
          >
            <MoreHorizontal aria-hidden className="size-icon-sm" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="w-56 p-space-xs"
          aria-label={actions}
        >
          <p className="px-space-sm py-space-xs text-xs break-all text-fg-muted">
            {t('common.modelPicker.identity', { id: model.id })}
          </p>
          {model.provider_name === 'Kling' && (
            <p className="px-space-sm text-xs text-fg-muted">
              {t('settings.models.connection.klingProbe')}
            </p>
          )}
          {model.provider_name !== 'Kling' &&
            model.model_types.includes('image_generation') && (
              <p className="px-space-sm text-xs text-fg-muted">
                {t('settings.models.connection.instanceImageProbe')}
              </p>
            )}
          {model.provider_name !== 'Kling' &&
            model.model_types.includes('video_generation') && (
              <p className="px-space-sm text-xs text-fg-muted">
                {t('settings.models.connection.videoProbe')}
              </p>
            )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full justify-start"
            loading={check.isPending}
            disabled={disabled || model.effective_status !== 'active'}
            onClick={() => {
              onChecking?.(true)
              check.mutate(async () => {
                try {
                  return await modelProvidersAPI.verifyInstance(
                    model.provider_name,
                    model.instance_id,
                    model,
                  )
                } finally {
                  onChecking?.(false)
                }
              })
            }}
          >
            {t('settings.models.instances.testModel')}
          </Button>
          {check.isError && (
            <p role="alert" className="px-space-sm text-xs text-danger-fg">
              {t(
                probeTimedOut(check.error)
                  ? 'settings.models.connection.probe.timeout'
                  : 'settings.models.connection.invalid',
              )}
            </p>
          )}
          {check.isSuccess && (
            <output className="block px-space-sm text-xs break-all text-success-fg">
              {t('settings.models.connection.verifiedModel', {
                name: model.name,
              })}
            </output>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => {
              setOpen(false)
              onRemove()
            }}
            className="w-full justify-start text-danger-fg"
          >
            <Trash2 aria-hidden className="size-icon-sm" />
            {t('common.delete')}
          </Button>
        </PopoverContent>
      </Popover>
    </span>
  )
}
