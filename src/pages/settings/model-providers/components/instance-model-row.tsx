import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { TenantModel } from '@/api/llm-provider-types'
import { ModelCapabilities } from '@/components/models/model-capabilities'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Tooltip } from '@/components/ui/tooltip'
import { useState } from 'react'
import { InstanceModelForm } from './instance-model-form'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'

export function InstanceModelRow({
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
  const moreTypes = model.model_types
    .slice(3)
    .map((type) => t(`common.modelPicker.capabilities.${type}`))
  return (
    <li className="flex items-center justify-between gap-space-base py-3">
      <div className="min-w-0 space-y-1.5">
        <p className="truncate text-sm font-medium text-fg" title={model.name}>
          {model.name}
        </p>
        <div className="flex flex-wrap items-center gap-space-xs">
          <ModelCapabilities
            types={model.model_types.slice(0, 3)}
            tools={model.is_tools}
          />
          {moreTypes.length > 0 && (
            <Tooltip content={moreTypes.join('\n')} asChild portal>
              <span
                tabIndex={0}
                className="cursor-help rounded-radius-sm text-xs text-fg-muted outline-hidden focus-visible:ring-2 focus-visible:ring-line-focus"
              >
                …
              </span>
            </Tooltip>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-3">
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
              size="icon"
              variant="ghost"
              className="size-8 text-fg-subtle"
              aria-label={t('common.modelPicker.actions', { name: model.name })}
            >
              <MoreHorizontal aria-hidden className="size-4" />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            className="w-52 p-1"
            aria-label={t('common.modelPicker.actions', { name: model.name })}
          >
            <p className="text-xs font-normal text-fg-muted">
              {t('common.modelPicker.identity', { id: model.id })}
            </p>
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={() => {
                setOpen(false)
                onRemove()
              }}
              className="h-8 w-full justify-start text-danger-fg"
            >
              <Trash2 aria-hidden className="size-4" />
              {t('common.delete')}
            </Button>
          </PopoverContent>
        </Popover>
      </div>
    </li>
  )
}
