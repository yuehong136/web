import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  useProviderInstanceTask,
  useProviderInstanceTasks,
} from '@/hooks/use-model-provider-request'
import { useTranslation } from 'react-i18next'
import type { ModelInstance } from '@/api/llm-provider-types'
import { cn } from '@/lib/utils'
import { ProviderDisclosure, ProviderResult } from './provider-disclosure'

function TaskDetail({ instance, id }: { instance: ModelInstance; id: string }) {
  const { t } = useTranslation()
  const task = useProviderInstanceTask(instance.provider_name, instance.id, id)
  return (
    <ProviderResult query={task} section="providerTaskDetail">
      {(data) =>
        data.status === 'success' ? (
          <ol
            className="max-h-[50dvh] space-y-space-sm overflow-auto"
            aria-label={t('settings.models.providerTaskDetail.segments')}
          >
            {data.segments.map(({ index, content }) => (
              <li className="space-y-space-xs" key={index}>
                <p className="text-xs text-fg-muted">
                  {t('settings.models.providerTaskDetail.segment', { index })}
                </p>
                <p className="text-sm break-words whitespace-pre-wrap text-fg">
                  {content}
                </p>
              </li>
            ))}
          </ol>
        ) : (
          <output>{t(`settings.models.providerTasks.${data.status}`)}</output>
        )
      }
    </ProviderResult>
  )
}
function TaskList({ instance }: { instance: ModelInstance }) {
  const { t } = useTranslation()
  const [selected, setSelected] = useState<string>()
  const tasks = useProviderInstanceTasks(instance.provider_name, instance.id)
  return (
    <>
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
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto min-w-0 shrink p-0 text-left text-xs whitespace-normal"
                    aria-label={t('settings.models.providerTaskDetail.title', {
                      id: task_id,
                    })}
                    onClick={() => setSelected(task_id)}
                  >
                    <code className="break-all">{task_id}</code>
                  </Button>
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
      {selected && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setSelected(undefined)
          }}
        >
          <DialogContent size="md" modal>
            <DialogHeader>
              <DialogTitle className="break-all">
                {t('settings.models.providerTaskDetail.title', {
                  id: selected,
                })}
              </DialogTitle>
            </DialogHeader>
            <div className="px-space-lg pb-space-lg">
              <TaskDetail instance={instance} id={selected} />
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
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
