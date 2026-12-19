import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, RefreshCw } from 'lucide-react'
import { APIError } from '@/api/client'
import type { ModelInstance } from '@/api/llm-provider-types'
import { Button } from '@/components/ui/button'
import { useProviderInstanceTasks } from '@/hooks/use-model-provider-request'
import { cn } from '@/lib/utils'

function loadError(error: unknown) {
  if (error instanceof APIError) {
    switch (error.status) {
      case 400:
        return 'invalid'
      case 403:
        return 'denied'
      case 404:
        return 'missing'
      case 501:
        return 'unsupported'
    }
  }
  return 'loadFailed'
}

function TaskList({ instance }: { instance: ModelInstance }) {
  const { t } = useTranslation()
  const tasks = useProviderInstanceTasks(instance.provider_name, instance.id)
  return (
    <div
      className="space-y-space-xs rounded-radius-md bg-sunken px-space-md py-space-sm text-sm"
      aria-busy={tasks.isFetching}
    >
      <div className="flex items-center justify-between gap-space-sm">
        <p className="text-xs text-fg-muted">
          {t('settings.models.providerTasks.description')}
        </p>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          loading={tasks.isFetching}
          onClick={() => void tasks.refetch()}
          leftIcon={<RefreshCw aria-hidden className="size-icon-xs" />}
        >
          {t(tasks.isError ? 'common.retry' : 'common.refresh')}
        </Button>
      </div>
      {tasks.isError ? (
        <p role="alert" className="text-danger-fg">
          {t(`settings.models.providerTasks.${loadError(tasks.error)}`)}
        </p>
      ) : tasks.isPending ? (
        <output>{t('common.loading')}</output>
      ) : tasks.data.length === 0 ? (
        <output>{t('settings.models.providerTasks.empty')}</output>
      ) : (
        <ul
          className="max-h-64 divide-y divide-line-subtle overflow-y-auto"
          aria-label={t('settings.models.providerTasks.title')}
        >
          {tasks.data.map(({ task_id, status }) => (
            <li
              key={task_id}
              className="flex items-baseline justify-between gap-space-sm py-space-xs"
            >
              <code className="min-w-0 text-xs break-all">{task_id}</code>
              <span
                className={cn(
                  'shrink-0 text-xs font-medium',
                  status === 'failed' && 'text-danger-fg',
                  status === 'success' && 'text-success-fg',
                )}
              >
                {t(`settings.models.providerTasks.${status}`)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function ProviderTasks({ instance }: { instance: ModelInstance }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        aria-controls={id}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        leftIcon={
          <ChevronDown
            aria-hidden
            className={cn('size-icon-xs', !open && '-rotate-90')}
          />
        }
      >
        {t('settings.models.providerTasks.title')}
      </Button>
      <div id={id} hidden={!open}>
        {open && <TaskList instance={instance} />}
      </div>
    </div>
  )
}
