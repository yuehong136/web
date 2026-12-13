import {
  Circle,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleDot,
  CircleHelp,
  CircleMinus,
  CircleX,
  ListChecks,
  ListTodo,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { TaskGroup, TaskProgress } from '@/components/patterns/task-group'
import { Trace, TraceIcon, TraceLine, TraceTitle } from '@/components/ui/trace'
import { cn } from '@/lib/utils'
import { memorySegmentReasonKey } from '@/lib/memory-segments'
import type {
  MemoryDiscovery,
  MemoryDiscoveryBatch,
} from '@/types/memory-incremental'
import { BatchScope, BatchSources } from './memory-discovery-plan'
import { MemoryExecutionStatus } from './memory-execution-status'

const groups = [
  'attention',
  'active',
  'waiting',
  'analyzed',
  'canceled',
] as const
type Group = (typeof groups)[number]

function groupOf(batch: MemoryDiscoveryBatch): Group {
  if (
    batch.execution?.needs_operator_reconciliation ||
    batch.execution?.state === 'needs_reconciliation'
  )
    return 'attention'
  switch (batch.state) {
    case 'running':
    case 'submitted':
      return 'active'
    case 'planned':
    case 'created':
      return 'waiting'
    case 'analyzed':
    case 'canceled':
      return batch.state
    default:
      return 'attention'
  }
}

const groupIcons = {
  attention: <CircleAlert className="text-warning-fg" />,
  active: <CircleDot className="text-ai-fg" />,
  waiting: <ListTodo />,
  analyzed: <ListChecks className="text-success-fg" />,
  canceled: <CircleMinus />,
}

function batchHint(batch: MemoryDiscoveryBatch) {
  if (
    batch.execution?.needs_operator_reconciliation ||
    batch.execution?.state === 'needs_reconciliation'
  )
    return 'memory.recovery.operatorRequired'
  const code = batch.error_code || batch.execution?.error_code
  if (
    code === 'maintenance_input_budget_exceeded' ||
    code === 'dreaming_no_input_fits_budget' ||
    code === 'dreaming_input_metadata_budget_exceeded' ||
    code === 'incremental_context_deferred'
  )
    return 'memory.incremental.queue.budget'
  if (code === 'model_failed') return 'memory.incremental.queue.modelFailure'
  if (batch.state === 'failed') return 'memory.incremental.queue.failure'
  if (code?.startsWith('segment_')) return memorySegmentReasonKey(code)
  if (batch.state === 'unknown') return 'memory.incremental.queue.unknown'
  if (batch.state === 'stale') return 'memory.incremental.queue.staleHint'
  return 'memory.incremental.childNotCovered'
}

function BatchLine({
  batch,
  memoryId,
  group,
  ordinal,
}: {
  batch: MemoryDiscoveryBatch
  memoryId: string
  group: Group
  ordinal: number
}) {
  const { t } = useTranslation()
  const attention = group === 'attention'
  const code = batch.error_code || batch.execution?.error_code
  const running = group === 'active' && batch.state === 'running'
  const failed = batch.state === 'failed'
  const stateClass = cn(
    attention && 'text-warning-fg',
    failed && 'text-danger-fg',
    group === 'active' && 'text-ai-fg',
    group === 'analyzed' && 'text-success-fg',
  )
  return (
    <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-space-sm py-space-xs">
      <details className="min-w-0 flex-1 basis-48">
        <summary className="group/row flex min-h-8 cursor-pointer list-none items-start gap-space-xs rounded-radius-md px-space-xs py-space-sm text-sm focus-ring hover:bg-fill-hover [&::-webkit-details-marker]:hidden">
          <ChevronRight
            aria-hidden="true"
            className="mt-1 size-icon-xs shrink-0 group-open/row:rotate-90"
          />
          <TraceLine
            status={failed ? 'error' : running ? 'running' : undefined}
            className="flex-wrap gap-y-space-xs"
          >
            <TraceIcon className={stateClass}>
              {failed ? (
                <CircleX />
              ) : batch.state === 'unknown' ? (
                <CircleHelp />
              ) : attention ? (
                <CircleAlert />
              ) : group === 'analyzed' ? (
                <CircleCheck />
              ) : group === 'canceled' ? (
                <CircleMinus />
              ) : running ? (
                <CircleDot />
              ) : batch.state === 'submitted' ? (
                <CircleDashed />
              ) : (
                <Circle />
              )}
            </TraceIcon>
            <TraceTitle className="font-medium text-fg">
              {t('memory.incremental.childOrdinal', { ordinal })}
            </TraceTitle>
            <span className={stateClass}>
              {t(`memory.incremental.batchStates.${batch.state}`)}
            </span>
            <BatchScope batch={batch} />
          </TraceLine>
        </summary>
        <div className="min-w-0 space-y-space-sm rounded-radius-md bg-sunken p-space-base">
          {!batch.job_state && (
            <p className="text-xs">{t('memory.incremental.jobNotCreated')}</p>
          )}
          {attention &&
            batchHint(batch) !== 'memory.incremental.childNotCovered' && (
              <p className="text-xs">
                {t('memory.incremental.childNotCovered')}
              </p>
            )}
          {code && /^[a-zA-Z0-9_.-]{1,128}$/.test(code) && (
            <p className="text-xs">
              {t('memory.incremental.errorCode')}{' '}
              <code className="font-mono break-all">{code}</code>
            </p>
          )}
          <MemoryExecutionStatus execution={batch.execution} />
          <BatchSources batch={batch} />
          <details className="min-w-0 text-xs">
            <summary className="cursor-pointer rounded-radius-sm focus-ring">
              {t('memory.incremental.originalHandles')}
            </summary>
            <dl className="mt-space-sm grid min-w-0 gap-space-sm md:grid-cols-2">
              <dt>{t('memory.incremental.queue.batchId')}</dt>
              <dd className="font-mono break-all">{batch.batch_id}</dd>
              <dt>{t('memory.incremental.createHandle')}</dt>
              <dd className="font-mono break-all">
                {batch.create_operation_id}
              </dd>
              <dt>{t('memory.dreaming.analysisOperation')}</dt>
              <dd className="font-mono break-all">
                {batch.analysis_operation_id}
              </dd>
              <dt>{t('memory.dreaming.job')}</dt>
              <dd className="font-mono break-all">{batch.job_id}</dd>
            </dl>
          </details>
        </div>
      </details>
      {batch.job_id && batch.job_state && (
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="ms-auto text-accent-fg"
        >
          <Link
            to={`/memory/${encodeURIComponent(memoryId)}/maintenance?${new URLSearchParams({ job: batch.job_id, operation: batch.analysis_operation_id })}`}
          >
            {t(
              group === 'analyzed'
                ? 'memory.incremental.openChild'
                : 'memory.incremental.queue.inspect',
            )}
          </Link>
        </Button>
      )}
      {attention && (
        <p
          className={cn(
            'basis-full px-space-xs pb-space-xs text-xs leading-relaxed',
            stateClass,
          )}
        >
          {t(batchHint(batch))}
        </p>
      )}
    </div>
  )
}

export function MemoryDiscoveryQueue({
  value,
  memoryId,
}: {
  value: MemoryDiscovery
  memoryId: string
}) {
  const { t } = useTranslation()
  // Server counters may overlap. Only confirmed child analyses contribute
  // to this plan's meter. Neither source coverage nor publication is implied.
  const total = value.batches.length
  const offset = value.batches.some((item) => item.ordinal === 0) ? 1 : 0
  const items: Record<Group, MemoryDiscoveryBatch[]> = {
    attention: [],
    active: [],
    waiting: [],
    analyzed: [],
    canceled: [],
  }
  for (const batch of value.batches) items[groupOf(batch)].push(batch)
  const done = items.analyzed.length
  const label = t('memory.incremental.queue.progress', { done, total })
  const state = t(`memory.incremental.discoveryStates.${value.state}`)
  return (
    <div className="min-w-0 space-y-space-base">
      <div className="space-y-space-sm">
        <div className="flex flex-wrap items-center justify-between gap-space-sm text-sm font-medium">
          <span>{state}</span>
          {total > 0 && <output className="tabular-nums">{label}</output>}
        </div>
        {total > 0 && (
          <TaskProgress
            label={t('memory.incremental.progress.analyzed')}
            max={total}
            description={label}
            value={done}
          />
        )}
        <p className="text-xs leading-relaxed text-fg-muted">
          {t('memory.incremental.progressBoundary')}
        </p>
      </div>
      <Trace className="gap-space-xs">
        {groups.map((group) => {
          const batches = items[group]
          if (!batches.length) return null
          return (
            <TaskGroup
              key={group}
              icon={groupIcons[group]}
              title={t(`memory.incremental.queue.${group}`)}
              description={batches.length}
              autoOpen={
                group !== 'canceled' &&
                (group !== 'analyzed' || batches.length === 1)
              }
            >
              <ol className="scroll-area max-h-[min(44dvh,26rem)] min-w-0 divide-y divide-line-subtle overflow-y-auto">
                {batches.map((batch) => (
                  <li key={batch.batch_id}>
                    <BatchLine
                      batch={batch}
                      memoryId={memoryId}
                      group={group}
                      ordinal={batch.ordinal + offset}
                    />
                  </li>
                ))}
              </ol>
            </TaskGroup>
          )
        })}
      </Trace>
    </div>
  )
}
