import type { MemoryTargetConfirmation } from '@/types/memory-targets'
import { MemoryFragmentCoverage } from './memory-fragment-coverage'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { v4 as uuid } from 'uuid'
import { memoryAPI } from '@/api/memory'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SectionCard } from '@/components/patterns/section-card'
import { useMemoryDiscoveryCommand } from '@/hooks/use-memory-incremental'
import type {
  MemoryDiscovery,
  MemoryDiscoveryRun,
  MemoryDiscoveryProfile,
} from '@/types/memory-incremental'
import { MemoryDiscoveryQueue } from './memory-discovery-queue'
import {
  MemoryDiscoveryCountsView,
  MemoryDiscoveryProfileView,
  MemoryIncrementalBoundaries,
} from './memory-incremental-metadata'
import { incrementalErrorKey } from '@/lib/memory-incremental'

const identity = () => `memory-discovery-${uuid()}`

export function MemoryDiscoveryDetail({
  titleRef,
  memoryId,
  value,
  maxRuns,
  onRefresh,
  onPreviewProfile,
}: {
  titleRef?: React.Ref<HTMLSpanElement>
  memoryId: string
  value: MemoryDiscovery
  maxRuns: number
  onRefresh: () => void
  onPreviewProfile: (
    profile: MemoryDiscoveryProfile,
    confirmation?: MemoryTargetConfirmation,
  ) => void
}) {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const runId = params.get('run') ?? '',
    cancelId = params.get('cancel') ?? ''
  const storedLimit = params.get('run_limit')
  const [limit, setLimit] = useState(1)
  const maximum = Math.min(8, maxRuns)
  const originalLimit =
    storedLimit && /^[1-8]$/.test(storedLimit) ? Number(storedLimit) : null
  const run = useMemoryDiscoveryCommand(
    memoryId,
    (command: MemoryDiscoveryRun) =>
      memoryAPI.incremental.run(memoryId, value.discovery_id, command),
  )
  const cancel = useMemoryDiscoveryCommand(memoryId, (operationId: string) =>
    memoryAPI.incremental.cancel(memoryId, value.discovery_id, operationId),
  )
  const runAcknowledged = run.isSuccess && run.variables.operation_id === runId
  const cancelAcknowledged = cancel.isSuccess && cancel.variables === cancelId
  const replay = !!runId && !runAcknowledged
  const validLimit = Number.isInteger(limit) && limit >= 1 && limit <= maximum
  const workRemains = value.batches.some((batch) =>
    ['planned', 'created', 'unknown'].includes(batch.state),
  )
  const busy = run.isPending || cancel.isPending
  const submit = async () => {
    if (
      cancelId ||
      (!replay && !validLimit) ||
      (replay && originalLimit === null)
    )
      return
    const command = {
      operation_id: replay ? runId : identity(),
      limit: replay ? originalLimit! : limit,
    }
    setParams((previous) => {
      const next = new URLSearchParams(previous)
      next.set('run', command.operation_id)
      next.set('run_limit', String(command.limit))
      return next
    })
    try {
      await run.mutateAsync(command)
    } catch {
      /* Keep the exact original command in the URL; reads do not replay it. */
    }
  }
  const stop = async () => {
    const id = cancelId || identity()
    setParams((previous) => {
      const next = new URLSearchParams(previous)
      next.set('cancel', id)
      return next
    })
    try {
      await cancel.mutateAsync(id)
    } catch {
      /* Cancellation and actual drain remain server-owned. */
    }
  }
  const runError = run.isError && run.variables.operation_id === runId
  const cancelError = cancel.isError && cancel.variables === cancelId
  return (
    <SectionCard
      title={
        <span
          ref={titleRef}
          tabIndex={-1}
          className="scroll-mt-9 rounded-radius-sm focus-ring"
        >
          {t('memory.incremental.planDetail')}
        </span>
      }
    >
      <div className="space-y-space-base">
        <MemoryDiscoveryQueue value={value} memoryId={memoryId} />
        <div className="flex flex-wrap items-end gap-space-sm border-t border-line-subtle pt-space-base [&_button]:max-w-full [&_button]:whitespace-normal">
          <div className="space-y-space-xs">
            <Label htmlFor="incremental-run-limit">
              {t('memory.incremental.runLimit')}
            </Label>
            <Input
              id="incremental-run-limit"
              className="max-w-xs"
              type="number"
              min={1}
              max={maximum}
              value={
                replay
                  ? (originalLimit ?? '')
                  : Number.isNaN(limit)
                    ? ''
                    : limit
              }
              disabled={busy || replay || !!cancelId}
              onChange={(event) => setLimit(event.target.valueAsNumber)}
            />
          </div>
          <Button
            disabled={
              busy ||
              !!cancelId ||
              (replay ? originalLimit === null : !workRemains || !validLimit) ||
              ['canceled', 'stale'].includes(value.state)
            }
            onClick={() => void submit()}
          >
            {t(
              replay
                ? 'memory.incremental.retryOriginalRun'
                : 'memory.incremental.submitChildren',
            )}
          </Button>
          <Button variant="outline" onClick={onRefresh}>
            {t('memory.revisions.refreshStatus')}
          </Button>
          <Button
            variant="outline"
            disabled={
              busy ||
              value.state === 'stale' ||
              (value.state === 'canceled' && (!cancelId || cancelAcknowledged))
            }
            className="h-auto min-h-9 max-w-full whitespace-normal text-danger-fg"
            onClick={() => void stop()}
          >
            {t(
              cancelId
                ? 'memory.incremental.retryCancel'
                : 'memory.incremental.cancelPlan',
            )}
          </Button>
        </div>
        <p className="text-xs text-fg-muted">
          {t('memory.incremental.runBoundary')}
        </p>
        {runId && (
          <Alert
            variant={runError ? 'warning' : 'info'}
            className="space-y-space-xs"
          >
            <p>
              {t(
                runError
                  ? incrementalErrorKey(run.error)
                  : runAcknowledged
                    ? 'memory.incremental.runAccepted'
                    : 'memory.incremental.runRecovery',
              )}
            </p>
            <p className="font-mono text-xs break-all">{runId}</p>
          </Alert>
        )}
        {cancelId && (
          <Alert variant="warning" className="space-y-space-xs">
            <p>
              {t(
                cancelError
                  ? incrementalErrorKey(cancel.error)
                  : 'memory.incremental.cancelBoundary',
              )}
            </p>
            <p className="font-mono text-xs break-all">{cancelId}</p>
          </Alert>
        )}
        <details className="min-w-0 rounded-radius-lg border border-line p-space-base">
          <summary className="cursor-pointer rounded-radius-sm text-xs font-medium focus-ring">
            {t('memory.incremental.queue.identifiers')}
          </summary>
          <div className="mt-space-base min-w-0 space-y-space-base">
            <dl className="grid gap-space-sm text-sm md:grid-cols-2">
              <dt>{t('memory.incremental.knownBatch')}</dt>
              <dd className="font-mono break-all">{value.discovery_id}</dd>
              <dt>{t('memory.incremental.knownRequest')}</dt>
              <dd className="font-mono break-all">{value.operation_id}</dd>
            </dl>
            <dl className="grid grid-cols-2 gap-space-base text-sm md:grid-cols-4">
              {(
                [
                  'planned',
                  'created',
                  'submitted',
                  'running',
                  'analyzed',
                  'failed',
                  'canceled',
                  'blocked',
                  'pending',
                ] as const
              ).map((key) => (
                <div key={key}>
                  <dt className="text-xs text-fg-muted">
                    {t(`memory.incremental.progress.${key}`)}
                  </dt>
                  <dd className="font-medium">{value.progress[key]}</dd>
                </div>
              ))}
            </dl>
          </div>
        </details>
        <MemoryDiscoveryCountsView value={value.counts} snapshot />
        <MemoryFragmentCoverage value={value} live />
        <Button
          variant="outline"
          className="h-auto min-h-9 max-w-full text-left whitespace-normal"
          onClick={() =>
            onPreviewProfile(value.profile, value.target_preconditions)
          }
        >
          {t('memory.incremental.previewSavedProfile')}
        </Button>
        <MemoryDiscoveryProfileView
          profile={value.profile}
          fingerprint={value.profile_sha256}
        />
        <MemoryIncrementalBoundaries
          hasMore={value.has_more}
          tokenFit={value.token_fit}
        />
      </div>
    </SectionCard>
  )
}
