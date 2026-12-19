import { useTranslation } from 'react-i18next'
import type { ModelInstance } from '@/api/llm-provider-types'
import { useProviderInstanceTasks } from '@/hooks/use-model-provider-request'
import { cn } from '@/lib/utils'
import { ProviderDisclosure, ProviderResult } from './provider-disclosure'

function TaskList({ instance }: { instance: ModelInstance }) {
  const { t } = useTranslation()
  const tasks = useProviderInstanceTasks(instance.provider_name, instance.id)
  return (
    <ProviderResult query={tasks} section="providerTasks">
      {(rows) =>
        rows.length === 0 ? (
          <output>{t('settings.models.providerTasks.empty')}</output>
        ) : (
          <ul
            className="max-h-64 divide-y divide-line-subtle overflow-y-auto"
            aria-label={t('settings.models.providerTasks.title')}
          >
            {rows.map(({ task_id, status }) => (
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
        )
      }
    </ProviderResult>
  )
}

export function ProviderTasks({ instance }: { instance: ModelInstance }) {
  const { t } = useTranslation()
  return (
    <ProviderDisclosure title={t('settings.models.providerTasks.title')}>
      <TaskList instance={instance} />
    </ProviderDisclosure>
  )
}
