import { memo, type FC } from 'react'
import { useTranslation } from 'react-i18next'
import { ExternalLink, ListChecks, ListTodo } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Trace } from '@/components/ui/trace'
import { TaskGroup } from '@/components/patterns/task-group'
import { TASK_STATUS_CONFIG } from './constants'
import {
  GenerateTaskType,
  GenerateTaskStatus,
  type TraceInfo,
} from '@/hooks/use-generate-task'
import { TaskItem } from './task-item'

interface TaskDockProps {
  kbId: string
  graphStatus: GenerateTaskStatus
  raptorStatus: GenerateTaskStatus
  graphTrace: TraceInfo | null
  raptorTrace: TraceInfo | null
  disabled?: boolean
  isActionPending?: boolean
  onRun: (type: GenerateTaskType) => void
  onPause: (taskId: string, type: GenerateTaskType) => void
  onDelete: (type: GenerateTaskType) => void
}

const displayOrder = [
  GenerateTaskStatus.Failed,
  GenerateTaskStatus.Running,
  GenerateTaskStatus.Completed,
]

const TaskDockComponent: FC<TaskDockProps> = ({
  kbId,
  graphStatus,
  raptorStatus,
  graphTrace,
  raptorTrace,
  disabled,
  isActionPending,
  onRun,
  onPause,
  onDelete,
}) => {
  const { t } = useTranslation()
  const navigate = useNavigate()

  const items = [
    { type: GenerateTaskType.Graph, status: graphStatus, trace: graphTrace },
    { type: GenerateTaskType.Raptor, status: raptorStatus, trace: raptorTrace },
  ]
    .filter((item) => item.status !== GenerateTaskStatus.Start)
    .sort(
      (a, b) => displayOrder.indexOf(a.status) - displayOrder.indexOf(b.status),
    )

  if (!items.length) return null
  const active = items.some(
    (item) => item.status !== GenerateTaskStatus.Completed,
  )

  return (
    <Trace
      data-slot="generate-task-dock"
      className="scroll-area max-h-[min(38dvh,24rem)] shrink-0 overflow-y-auto border-b border-line-subtle px-space-md py-space-xs"
    >
      <TaskGroup
        key={kbId}
        title={t('knowledge.documents.generate.tasksTitle')}
        icon={
          active ? <ListTodo /> : <ListChecks className="text-success-fg" />
        }
        autoOpen={active}
        description={
          <output aria-atomic="true" className="flex flex-wrap gap-x-space-sm">
            {displayOrder.map((status) => {
              const count = items.filter(
                (item) => item.status === status,
              ).length
              if (!count) return null
              const config = TASK_STATUS_CONFIG[status]
              return (
                <span key={status} className={config.textClass}>
                  {t(config.textKey)} {count}
                </span>
              )
            })}
          </output>
        }
        actions={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ms-auto text-xs"
            onClick={() =>
              navigate(`/knowledge/${encodeURIComponent(kbId)}/logs`)
            }
          >
            <ExternalLink className="size-icon-xs" aria-hidden="true" />
            {t('knowledge.documents.generate.viewLogs')}
          </Button>
        }
      >
        <ul className="min-w-0 divide-y divide-line-subtle">
          {items.map((item) => (
            <li key={item.type}>
              <TaskItem
                compact
                kbId={kbId}
                type={item.type}
                status={item.status}
                traceData={item.trace}
                disabled={disabled}
                isActionPending={isActionPending}
                onRun={onRun}
                onPause={onPause}
                onDelete={onDelete}
              />
            </li>
          ))}
        </ul>
      </TaskGroup>
    </Trace>
  )
}

export const TaskDock = memo(TaskDockComponent)
