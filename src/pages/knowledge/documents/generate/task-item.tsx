import { memo, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import {
  ChevronDown,
  CircleAlert,
  CircleCheck,
  CircleDot,
  CircleStop,
  Eye,
  Network,
  Play,
  RotateCcw,
  Trash2,
  TreePine,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { TaskProgress } from '@/components/patterns/task-group'
import { TraceIcon, TraceLine, TraceTitle } from '@/components/ui/trace'
import { Tooltip } from '@/components/ui/tooltip'
import {
  GenerateTaskType,
  GenerateTaskStatus,
  type TraceInfo,
} from '@/hooks/use-generate-task'
import { datasetGraphPath } from '@/hooks/use-knowledge-request'
import { TASK_TYPE_CONFIG, TASK_STATUS_CONFIG } from './constants'

const IconMap = { Network, TreePine } as const

interface TaskItemProps {
  kbId: string
  type: GenerateTaskType
  status: GenerateTaskStatus
  traceData: TraceInfo | null
  disabled?: boolean
  isActionPending?: boolean
  compact?: boolean
  onRun: (type: GenerateTaskType) => void
  onPause: (taskId: string, type: GenerateTaskType) => void
  onDelete: (type: GenerateTaskType) => void
}

/** The latest line carries the current step or failure. Keep the whole log available. */
function TaskLog({ message, failed }: { message: string; failed: boolean }) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const id = useId()
  const trimmed = message.trim()
  if (!trimmed) return null
  const latest = trimmed.slice(trimmed.lastIndexOf('\n') + 1)
  return (
    <div className="min-w-0 text-xs leading-relaxed text-fg-muted">
      <button
        type="button"
        className="flex min-h-7 w-full min-w-0 cursor-pointer items-center gap-space-xs rounded-radius-sm text-left focus-ring hover:bg-fill-hover"
        aria-label={t(
          expanded
            ? 'knowledge.documents.generate.collapse'
            : 'knowledge.documents.generate.expandLogs',
        )}
        aria-describedby={id + '-latest'}
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded((open) => !open)}
      >
        <ChevronDown
          aria-hidden="true"
          className={cn('size-icon-xs shrink-0', expanded && 'rotate-180')}
        />
        <span
          id={id + '-latest'}
          className={cn('truncate', failed && 'text-danger-fg')}
        >
          {latest}
        </span>
        <span className="ms-auto shrink-0 text-accent-fg">
          {t(
            expanded
              ? 'knowledge.documents.generate.collapse'
              : 'knowledge.documents.generate.expandLogs',
          )}
        </span>
      </button>
      <div
        id={id}
        hidden={!expanded}
        className="scroll-area mt-space-xs max-h-40 overflow-y-auto rounded-radius-md bg-sunken p-space-sm wrap-anywhere whitespace-pre-wrap"
      >
        {message}
      </div>
    </div>
  )
}

/** Adapts AI Elements' TodoLine to an independently managed generation task. */
export const TaskItem = memo(function TaskItem({
  kbId,
  type,
  status,
  traceData,
  disabled = false,
  isActionPending = false,
  compact = false,
  onRun,
  onPause,
  onDelete,
}: TaskItemProps) {
  const { t } = useTranslation()
  const config = TASK_TYPE_CONFIG[type]
  const label = t(config.labelKey)
  const state = TASK_STATUS_CONFIG[status]
  const running = status === GenerateTaskStatus.Running
  const failed = status === GenerateTaskStatus.Failed
  const complete = status === GenerateTaskStatus.Completed
  const Icon = failed
    ? CircleAlert
    : running
      ? CircleDot
      : complete
        ? CircleCheck
        : IconMap[config.icon]

  // The service uses negative progress to signal failure. Only a confirmed
  // completion can be shown as 100%, even when the last reported value rounds up.
  const raw = traceData?.progress
  const percent =
    running && raw != null && Number.isFinite(raw) && raw >= 0 && raw < 1
      ? Math.min(99, Math.round(raw * 100))
      : null

  return (
    <fieldset
      aria-label={label}
      className={cn(
        'min-w-0 space-y-space-xs',
        compact
          ? 'py-space-xs'
          : 'rounded-radius-lg border border-line p-space-sm',
      )}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-space-sm gap-y-space-xs">
        <TraceLine
          status={running ? 'running' : failed ? 'error' : undefined}
          className="flex-wrap gap-y-space-xs"
        >
          <TraceIcon className={state.textClass}>
            <Icon />
          </TraceIcon>
          <TraceTitle className="font-medium whitespace-normal text-fg">
            {label}
          </TraceTitle>
          <span className={cn('text-xs tabular-nums', state.textClass)}>
            {t(state.textKey)}
            {percent != null && ` · ${percent}%`}
          </span>
        </TraceLine>
        <div className="ms-auto flex items-center gap-space-xs">
          {running ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-xs"
              disabled={!traceData?.id || isActionPending}
              onClick={() => traceData?.id && onPause(traceData.id, type)}
            >
              <CircleStop aria-hidden="true" />
              {t('knowledge.documents.generate.pause')}
            </Button>
          ) : (
            <Button
              type="button"
              variant={failed ? 'outline' : 'ghost'}
              size="sm"
              className="text-xs"
              disabled={disabled || isActionPending}
              onClick={() => onRun(type)}
            >
              {failed ? (
                <RotateCcw aria-hidden="true" />
              ) : (
                <Play aria-hidden="true" />
              )}
              {t(state.actionTextKey)}
            </Button>
          )}
          {complete && type === GenerateTaskType.Graph && (
            <Button asChild variant="ghost" size="sm" className="text-xs">
              <Link to={datasetGraphPath(kbId)}>
                <Eye aria-hidden="true" />
                {t('knowledge.documents.generate.viewResult')}
              </Link>
            </Button>
          )}
          {complete && (
            <Tooltip content={t('knowledge.documents.generate.deleteResult')}>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t('knowledge.documents.generate.deleteResult')}
                disabled={isActionPending}
                onClick={() => onDelete(type)}
              >
                <Trash2 className="text-danger-fg" aria-hidden="true" />
              </Button>
            </Tooltip>
          )}
        </div>
      </div>
      {percent != null && (
        <TaskProgress label={label} max={100} value={percent} />
      )}
      {!compact && !failed && !running && (
        <p className="text-xs text-fg-subtle">{t(config.descriptionKey)}</p>
      )}
      {traceData?.progress_msg && (running || failed) && (
        <TaskLog
          key={traceData.id}
          message={traceData.progress_msg}
          failed={failed}
        />
      )}
    </fieldset>
  )
})
