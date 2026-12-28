import { useTranslation } from 'react-i18next'
import { MonitorUp, Network, PanelRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { TableCell, TableRow } from '@/components/ui/table'
import { Tooltip } from '@/components/ui/tooltip'
import { FileStatusBadge } from '../FileStatusBadge'
import { LogTabType, ProcessingType, RunningStatus } from '../constants'
import { getParserLabel } from '../../documents/parser-method-cell'
import { formatSecondsToHumanReadable, taskTypeLabel } from '../utils'
import type { LogTableItem } from '../types'
import { LogFileIcon } from './log-file-icon'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { ListTime } from '@/components/patterns/list-time'
import { RecordRow } from '@/components/patterns/record-list'
import { cn } from '@/lib/utils'

// The built-in parser ("naive") and untitled runs read as the general pipeline.
const pipelineAvatarName = (title?: string) =>
  !title || title.toLowerCase() === 'naive' ? 'General' : title

interface LogTableRowProps {
  item: LogTableItem
  activeTab: LogTabType
  onViewDetail: (item: LogTableItem) => void
  /** Shown in the Inspector. */
  active?: boolean
}

const CELL = 'px-space-base py-space-sm'

export function LogTableRow({
  item,
  activeTab,
  onViewDetail,
  active = false,
}: LogTableRowProps) {
  const { t } = useTranslation()
  const isFileLogs = activeTab === LogTabType.FILE_LOGS
  const pipeline = item.pipeline_title
    ? getParserLabel(t, item.pipeline_title)
    : '—'

  return (
    <TableRow
      aria-current={active || undefined}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest('button, a')) return
        onViewDetail(item)
      }}
      className={cn('cursor-pointer', active && 'bg-accent-soft')}
    >
      {isFileLogs && (
        <>
          <TableCell className={cn(CELL, 'max-w-80 pl-space-md')}>
            <Tooltip asChild content={<span>{item.document_name}</span>}>
              <div className="flex min-w-0 cursor-help items-center gap-space-sm">
                <LogFileIcon suffix={item.document_suffix} />
                <span className="truncate text-sm text-fg">
                  {item.document_name || '-'}
                </span>
              </div>
            </Tooltip>
          </TableCell>
          <TableCell className={CELL}>
            {!item.source_from ||
            item.source_from === 'local' ||
            item.source_from === '' ? (
              <span className="inline-flex items-center gap-space-xs text-sm whitespace-nowrap text-fg-muted">
                <MonitorUp
                  className="size-icon-sm text-fg-subtle"
                  aria-hidden="true"
                />
                {t('knowledge.logs.detail.localUpload')}
              </span>
            ) : (
              <span className="text-sm text-fg-muted capitalize">
                {item.source_from}
              </span>
            )}
          </TableCell>
          <TableCell className={CELL}>
            <div className="flex items-center gap-space-sm whitespace-nowrap">
              <EntityAvatar
                name={pipeline}
                seed={pipelineAvatarName(item.pipeline_title)}
                size="xs"
                shape="circle"
              />
              <span className="text-sm text-fg">{pipeline}</span>
            </div>
          </TableCell>
        </>
      )}

      <TableCell className={cn(CELL, !isFileLogs && 'pl-space-md')}>
        <span className="text-sm whitespace-nowrap text-fg-muted">
          <StartTime value={item.process_begin_at} />
        </span>
      </TableCell>
      <TableCell className={CELL}>
        <span className="inline-flex items-center gap-space-sm text-sm whitespace-nowrap text-fg">
          {!isFileLogs &&
            (item.task_type === ProcessingType.STRUCTURE_GRAPH ||
              item.task_type === ProcessingType.KNOWLEDGE_GRAPH ||
              item.task_type === ProcessingType.LEGACY_KNOWLEDGE_GRAPH) && (
              <Network
                aria-hidden="true"
                className="size-icon-sm shrink-0 text-fg-muted"
              />
            )}
          {taskTypeLabel(item.task_type, t)}
        </span>
      </TableCell>
      <TableCell className={CELL}>
        <FileStatusBadge status={item.operation_status as RunningStatus} />
      </TableCell>
      <TableCell className={cn(CELL, 'w-px px-space-sm')}>
        <Tooltip content={t('knowledge.logs.table.viewDetail')}>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => onViewDetail(item)}
            aria-label={t('knowledge.logs.table.viewDetail')}
          >
            <PanelRight className="size-icon-sm" aria-hidden="true" />
          </Button>
        </Tooltip>
      </TableCell>
    </TableRow>
  )
}

/** The same log as a list item on a phone. */
export function LogRecord({
  item,
  activeTab,
  onViewDetail,
  active,
}: LogTableRowProps) {
  const { t } = useTranslation()
  const isFileLogs = activeTab === LogTabType.FILE_LOGS
  const task = taskTypeLabel(item.task_type, t)
  const title = isFileLogs ? item.document_name : task
  return (
    <RecordRow
      title={title || '-'}
      leading={
        isFileLogs ? <LogFileIcon suffix={item.document_suffix} /> : undefined
      }
      status={
        <FileStatusBadge status={item.operation_status as RunningStatus} />
      }
      facts={[
        {
          key: 'time',
          label: t('knowledge.logs.table.startTime'),
          value: <StartTime value={item.process_begin_at} />,
        },
        Boolean(item.process_duration) && {
          key: 'duration',
          label: t('knowledge.logs.detail.duration'),
          value: formatSecondsToHumanReadable(item.process_duration ?? 0),
        },
        isFileLogs &&
          Boolean(item.task_type) && {
            key: 'task',
            label: t('knowledge.logs.table.taskType'),
            value: task,
          },
      ]}
      active={active}
      onOpen={() => onViewDetail(item)}
    />
  )
}

/** A log is read for when something ran: the minute, with seconds on hover. */
function StartTime({ value }: { value?: string | null }) {
  return (
    <ListTime
      value={value ? Date.parse(value) : null}
      format="compact"
      fallback="—"
    />
  )
}
