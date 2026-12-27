import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Brain, RefreshCw } from 'lucide-react'
import { ConsolePageTemplate } from '@/components/page-templates/console-page-template'
import { PageHeader } from '@/components/patterns/page-header'
import {
  PageLoadingState,
  PageErrorState,
  PageEmptyState,
} from '@/components/patterns/page-states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert } from '@/components/ui/alert'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { MemorySidebar } from '@/components/memory/MemorySidebar'
import { MemoryPageNotes } from '@/components/memory/memory-page-notes'
import { MemoryTime } from '@/components/memory/memory-time'
import { MemoryOperationPanel } from '@/components/memory/memory-operation-panel'
import { useRegisterSecondaryNavigation } from '@/components/layout/workbench-navigation'
import { memoryKeys } from '@/hooks/use-memory'
import { useMemoryOperationInbox } from '@/hooks/use-memory-operation-inbox'
import { useMemoryRecoverySelection } from '@/hooks/use-memory-recovery-selection'
import { memoryRevisionKeys } from '@/hooks/memory-revision-keys'
import {
  clearDeletedMemory,
  clearUnavailableMemoryBodies,
  confirmedMemoryDeletion,
} from '@/hooks/memory-deletion-cache'
import type { Memory } from '@/types/memory'
import type {
  MemoryOperation,
  MemoryOperationSummary,
} from '@/types/memory-revisions'
import { memoryOperationReady } from '@/lib/memory-operation'
import { cn } from '@/lib/utils'

function operationLabel(operation: MemoryOperationSummary): string {
  if (
    operation.needs_operator_reconciliation ||
    operation.execution?.needs_operator_reconciliation
  )
    return 'memory.recovery.operatorNeeded'
  if (operation.kind === 'context_compact')
    return 'memory.compaction.recoveryLabel'
  if (operation.execution)
    return `memory.recovery.executionStates.${operation.execution.state}`
  if (
    operation.status === 'persistence_unknown' ||
    operation.index_sync_status === 'unknown'
  )
    return 'memory.recovery.unknown'
  return memoryOperationReady(operation)
    ? 'memory.recovery.ready'
    : 'memory.recovery.pending'
}

export function MemoryOperationsPage() {
  const { id } = useParams<{ id: string }>()
  return id ? <MemoryOperations key={id} memoryId={id} /> : null
}

function MemoryOperations({ memoryId }: { memoryId: string }) {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const [params, setParams] = useSearchParams()
  const { operationId, selectOperation } = useMemoryRecoverySelection()
  const view = params.get('view') === 'all' ? 'all' : 'pending'
  const [pagination, setPagination] = useState<{
    view: string
    cursors: string[]
  }>({ view, cursors: [] })
  const cursors = pagination.view === view ? pagination.cursors : []
  const cursor = cursors.at(-1)
  const inbox = useMemoryOperationInbox(memoryId, view, cursor)
  const memoryState = inbox.data?.memory_state
  const clearedDeletion = useRef('')
  // This page also answers for a memory that is gone, so it reads neither the
  // memory nor its capabilities: name and sections come from what was read
  // before, or from the inbox reporting that the memory is still there.
  const known = cache.getQueryData<Memory>(memoryKeys.detail(memoryId)) ?? null
  const available = memoryState ? memoryState === 'active' : !!known
  const sidebar = useMemo(
    () => (
      <MemorySidebar
        memory={available ? known : null}
        memoryId={memoryId}
        recoveryOnly={!available}
        cachedOnly
      />
    ),
    [available, known, memoryId],
  )
  const definition = useMemo(
    () => ({
      section: 'knowledge' as const,
      title: t('memory.recovery.title'),
      groups: [],
      contentOnly: true,
      content: sidebar,
    }),
    [sidebar, t],
  )
  const managed = useRegisterSecondaryNavigation(definition)
  useEffect(() => {
    if (!operationId && inbox.data?.operations[0]) {
      const first = inbox.data.operations[0]
      selectOperation(first.operation_id, first.job_id ?? undefined, {
        replace: true,
      })
    }
  }, [operationId, inbox.data, selectOperation])
  useEffect(() => {
    if (
      inbox.data?.memory_state === 'deleted' &&
      !params.has('view') &&
      !inbox.data.operations.length
    ) {
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous)
          next.set('view', 'all')
          return next
        },
        { replace: true },
      )
    }
  }, [inbox.data, params, setParams])
  useEffect(() => {
    if (memoryState && memoryState !== 'active')
      void clearUnavailableMemoryBodies(cache, memoryId)
  }, [cache, memoryId, memoryState])
  const selectedSummary = inbox.data?.operations.find(
    (operation) => operation.operation_id === operationId,
  )
  useEffect(() => {
    if (selectedSummary)
      void cache.invalidateQueries({
        queryKey: memoryRevisionKeys.operation(
          memoryId,
          selectedSummary.operation_id,
        ),
      })
  }, [cache, memoryId, selectedSummary])
  const onStatus = useCallback(
    (operation: MemoryOperation) => {
      if (
        confirmedMemoryDeletion(operation) &&
        clearedDeletion.current !== operation.operation_id
      ) {
        clearedDeletion.current = operation.operation_id
        void clearDeletedMemory(cache, memoryId)
      }
    },
    [cache, memoryId],
  )
  const refresh = () => {
    void inbox.refetch()
    if (operationId)
      void cache.invalidateQueries({
        queryKey: memoryRevisionKeys.operation(memoryId, operationId),
      })
  }
  const changeView = (nextView: 'pending' | 'all') => {
    setPagination({ view: nextView, cursors: [] })
    setParams((previous) => {
      const next = new URLSearchParams(previous)
      next.set('view', nextView)
      return next
    })
  }
  return (
    <ConsolePageTemplate
      rail={
        managed ? undefined : (
          <div className="hidden w-64 shrink-0 md:block">{sidebar}</div>
        )
      }
    >
      <PageHeader
        title={t('memory.recovery.title')}
        context={t('memory.common.allMemories')}
        description={t('memory.recovery.description')}
        actions={[
          {
            key: 'back',
            label: t('memory.common.allMemories'),
            to: '/memory',
            back: true,
          },
          {
            key: 'notes',
            label: t('memory.page.notes'),
            // Beside the title on phones, too: it opens a note, not a page.
            primary: true,
            control: (
              <MemoryPageNotes
                notes={[
                  'memory.recovery.notes.read',
                  'memory.recovery.notes.act',
                ]}
              />
            ),
          },
          inbox.data?.memory_state === 'active' && {
            key: 'open',
            label: t('memory.recovery.openMemory'),
            phoneIcon: <Brain aria-hidden="true" />,
            to: `/memory/${encodeURIComponent(memoryId)}`,
            variant: 'outline',
          },
        ]}
      />
      <div className="space-y-space-lg p-space-lg">
        {inbox.data?.memory_state && inbox.data.memory_state !== 'active' && (
          <Alert variant="warning">
            {t(`memory.recovery.memoryStates.${inbox.data.memory_state}`)}
          </Alert>
        )}
        <section aria-label={t('memory.recovery.inbox')}>
          <div className="mb-space-base flex flex-wrap items-center gap-space-sm">
            <SegmentedControl
              aria-label={t('memory.recovery.inbox')}
              value={view}
              onValueChange={changeView}
              options={[
                { value: 'pending', label: t('memory.recovery.pendingView') },
                { value: 'all', label: t('memory.recovery.allView') },
              ]}
            />
            <Button
              variant="ghost"
              size="icon"
              className="max-md:size-11"
              aria-label={t('memory.revisions.refreshStatus')}
              title={t('memory.revisions.refreshStatus')}
              disabled={inbox.isFetching}
              onClick={refresh}
            >
              <RefreshCw
                aria-hidden="true"
                className={cn(
                  'size-icon-sm',
                  inbox.isFetching && 'animate-spin motion-reduce:animate-none',
                )}
              />
            </Button>
            <OperationLookup onOpen={selectOperation} />
          </div>
          {inbox.isPending ? (
            <PageLoadingState />
          ) : inbox.isError ? (
            <PageErrorState
              description={t('memory.recovery.discoveryFailed')}
              onRetry={() => inbox.refetch()}
            />
          ) : !inbox.data.operations.length ? (
            <PageEmptyState
              title={t('memory.recovery.empty')}
              description={t('memory.recovery.emptyDescription')}
            />
          ) : (
            <ul className="space-y-space-sm">
              {inbox.data.operations.map((operation) => (
                <li
                  key={operation.operation_id}
                  className="space-y-space-sm rounded-radius-lg border border-line p-space-base"
                >
                  <button
                    type="button"
                    className="w-full space-y-space-xs text-left focus-visible:ring-2 focus-visible:ring-line-focus"
                    aria-pressed={operationId === operation.operation_id}
                    onClick={() =>
                      selectOperation(
                        operation.operation_id,
                        operation.job_id ?? undefined,
                      )
                    }
                  >
                    <span className="block text-sm font-medium">
                      {t(operationLabel(operation))}
                    </span>
                    <span className="block text-xs text-fg-muted">
                      {t(`memory.recovery.kinds.${operation.kind}`, {
                        defaultValue: t('memory.recovery.kinds.other'),
                      })}{' '}
                      · <MemoryTime value={operation.updated_at} />
                    </span>
                  </button>
                  {operation.job_id && inbox.data.memory_state === 'active' && (
                    <Button asChild variant="ghost" size="sm">
                      <Link
                        to={`/memory/${encodeURIComponent(memoryId)}/maintenance?${new URLSearchParams({ job: operation.job_id, operation: operation.operation_id })}`}
                      >
                        {t('memory.recovery.openJob')}
                      </Link>
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {(cursors.length > 0 || inbox.data?.next_cursor) && (
            <div className="mt-space-base flex gap-space-sm">
              <Button
                variant="outline"
                disabled={!cursors.length || inbox.isFetching}
                onClick={() =>
                  setPagination({ view, cursors: cursors.slice(0, -1) })
                }
              >
                {t('memory.recovery.previous')}
              </Button>
              <Button
                variant="outline"
                disabled={!inbox.data?.next_cursor || inbox.isFetching}
                onClick={() =>
                  setPagination({
                    view,
                    cursors: [...cursors, inbox.data!.next_cursor!],
                  })
                }
              >
                {t('memory.recovery.next')}
              </Button>
            </div>
          )}
        </section>
        {operationId && (
          <MemoryOperationPanel
            key={operationId}
            memoryId={memoryId}
            operationId={operationId}
            poll
            onRefresh={refresh}
            onStatus={onStatus}
          />
        )}
      </div>
    </ConsolePageTemplate>
  )
}

/** For somebody who was given a number, by a message or by support. */
function OperationLookup({
  onOpen,
}: {
  onOpen: (operationId: string) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" className="ml-auto text-fg-muted max-md:h-11">
          {t('memory.recovery.knownOperation')}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label={t('memory.recovery.knownOperation')}
        className="w-80"
      >
        <form
          className="space-y-space-xs"
          onSubmit={(event) => {
            event.preventDefault()
            if (!value.trim()) return
            onOpen(value.trim())
            setOpen(false)
          }}
        >
          <Label htmlFor="memory-known-operation">
            {t('memory.recovery.operationId')}
          </Label>
          <div className="flex gap-space-sm">
            <Input
              id="memory-known-operation"
              autoComplete="off"
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
            <Button type="submit" variant="outline" disabled={!value.trim()}>
              {t('memory.dreaming.open')}
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  )
}
