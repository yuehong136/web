import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import type { TenantModel } from '@/api/llm-provider-types'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { InstanceModelForm } from './instance-model-form'
import { Switch } from '@/components/ui/switch'

/**
 * The controls at the end of a model row: its switch, type editor and menu with the
 * model's opaque ID and the delete action.
 */
export function ModelRowActions({
  model,
  pending,
  onToggle,
  onRemove,
}: {
  model: TenantModel
  pending: boolean
  onToggle: (active: boolean) => void
  onRemove: () => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const actions = t('common.modelPicker.actions', { name: model.name })
  return (
    <span className="flex items-center justify-end gap-space-xs">
      <Switch
        aria-label={t('settings.models.instances.enabled', {
          name: model.name,
        })}
        checked={model.status === 'active'}
        disabled={pending}
        onCheckedChange={onToggle}
      />
      <InstanceModelForm
        provider={model.provider_name}
        instance={model.instance_name}
        model={model}
        trigger={
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={t('settings.models.instances.editModelTypes')}
            title={t('settings.models.instances.editModelTypes')}
            disabled={pending}
          >
            <Pencil aria-hidden className="size-icon-sm" />
          </Button>
        }
      />
      <Popover open={open} onOpenChange={setOpen}>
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
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pending}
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
