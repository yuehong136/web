import { ChevronRight, Circle, CircleAlert, Route } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { TaskGroup } from '@/components/patterns/task-group'
import { Trace, TraceIcon, TraceLine, TraceTitle } from '@/components/ui/trace'
import { memorySegmentReasonKey } from '@/lib/memory-segments'
import type {
  MemoryDiscoveryPreview,
  MemoryDiscoveryPreviewBatch,
  MemoryDiscoverySource,
} from '@/types/memory-incremental'
import { MemoryFragmentProvenance } from './memory-fragment-provenance'

/** Fragment slots can refer to the same source. Keep those units distinct. */
export function BatchScope({ batch }: { batch: MemoryDiscoveryPreviewBatch }) {
  const { t } = useTranslation()
  return (
    <span className="flex min-w-0 flex-wrap gap-x-space-base text-xs text-fg-muted tabular-nums">
      <span>
        {t(
          batch.primary_sources.some((source) => source.fragment)
            ? 'memory.segments.selectedFragments'
            : 'memory.incremental.primary_sources',
        )}{' '}
        {batch.primary_sources.length}
      </span>
      {batch.context_sources.length > 0 && (
        <span>
          {t('memory.incremental.context_sources')}{' '}
          {batch.context_sources.length}
        </span>
      )}
    </span>
  )
}

export function BatchSources({
  batch,
}: {
  batch: MemoryDiscoveryPreviewBatch
}) {
  const { t } = useTranslation()
  return (
    <div className="grid min-w-0 gap-space-sm text-xs sm:grid-cols-2">
      {(['primary_sources', 'context_sources'] as const).map((kind) => (
        <div key={kind} className="min-w-0 space-y-space-xs">
          <p className="font-medium text-fg">
            {t(`memory.incremental.${kind}`)}
          </p>
          {batch[kind].length ? (
            <ul className="space-y-space-sm">
              {batch[kind].map((source) => (
                <li
                  key={source.fragment?.fragment_id ?? source.source_id}
                  className="space-y-space-xs"
                >
                  <p className="font-mono break-all">
                    {source.source_id} [{source.source_revision}/
                    {source.source_generation}]
                  </p>
                  <MemoryFragmentProvenance fragment={source.fragment} />
                </li>
              ))}
            </ul>
          ) : (
            <span>{t('memory.incremental.none')}</span>
          )}
        </div>
      ))}
    </div>
  )
}

const sourceKey = (source: MemoryDiscoverySource) =>
  [source.source_id, source.source_revision, source.source_generation].join('/')

export function previewScope(preview: MemoryDiscoveryPreview) {
  // Selected rows can include deferred entries or several fragments of a
  // single version. Context rows provide references and are never counted.
  const planned = new Set<string>()
  const deferred = new Set(preview.blocked_sources?.map(sourceKey))
  let jobs = 0
  for (const batch of preview.batches) {
    if (!batch.error_code) jobs++
    const target = batch.error_code ? deferred : planned
    for (const source of batch.primary_sources) target.add(sourceKey(source))
  }
  return {
    sources: planned.size,
    jobs,
    // Inventory-blocked versions were excluded before the planner ran.
    blocked:
      preview.counts.blocked +
      Math.max(deferred.size, preview.source_coverage?.blocked ?? 0),
  }
}

export function MemoryDiscoverySourcePlan({
  preview,
}: {
  preview: MemoryDiscoveryPreview
}) {
  const { t } = useTranslation()
  const { batches } = preview
  const { sources, jobs, blocked } = previewScope(preview)
  const offset = batches.some((item) => item.ordinal === 0) ? 1 : 0
  if (!batches.length && !blocked) return null
  return (
    <Trace>
      <output className="flex flex-wrap items-center gap-x-space-base gap-y-space-xs text-sm tabular-nums">
        {jobs > 0 && (
          <span className="font-medium text-fg">
            {t('memory.incremental.queue.plan', { sources, jobs })}
          </span>
        )}
        {blocked > 0 && (
          <span className="inline-flex items-center gap-space-xs text-warning-fg">
            <CircleAlert aria-hidden="true" className="size-icon-sm" />
            {t('memory.incremental.queue.blocked', { blocked })}
          </span>
        )}
      </output>
      {batches.length > 0 && (
        <TaskGroup
          icon={<Route className="text-ai-fg" />}
          title={t('memory.incremental.sourcePlan', { count: batches.length })}
        >
          <ol className="scroll-area max-h-[min(42dvh,22rem)] min-w-0 divide-y divide-line-subtle overflow-y-auto">
            {batches.map((batch) => (
              <li key={batch.ordinal}>
                <details>
                  <summary className="group/row flex min-h-9 cursor-pointer list-none items-start gap-space-xs rounded-radius-md px-space-xs py-space-sm text-sm text-fg-muted focus-ring hover:bg-fill-hover [&::-webkit-details-marker]:hidden">
                    <ChevronRight
                      aria-hidden="true"
                      className="mt-1 size-icon-xs shrink-0 group-open/row:rotate-90"
                    />
                    <TraceLine
                      status={batch.error_code ? undefined : 'pending'}
                      className="w-full flex-wrap gap-y-space-xs opacity-100"
                    >
                      <TraceIcon>
                        {batch.error_code ? (
                          <CircleAlert className="text-warning-fg" />
                        ) : (
                          <Circle />
                        )}
                      </TraceIcon>
                      <TraceTitle className="font-medium text-fg">
                        {t('memory.incremental.childOrdinal', {
                          ordinal: batch.ordinal + offset,
                        })}
                      </TraceTitle>
                      <BatchScope batch={batch} />
                      {batch.primary_sources.length === 1 && (
                        <span className="min-w-0 font-mono text-xs break-all">
                          {batch.primary_sources[0].source_id.length > 6
                            ? '…'
                            : '#'}
                          {batch.primary_sources[0].source_id.slice(-6)}
                        </span>
                      )}
                      {batch.primary_sources.length === 1 &&
                        batch.primary_sources[0].fragment && (
                          <span className="text-xs">
                            {t('memory.segments.fragment', {
                              number:
                                batch.primary_sources[0].fragment.part_index +
                                1,
                              total:
                                batch.primary_sources[0].fragment.part_count,
                            })}
                          </span>
                        )}
                      {batch.error_code && (
                        <span className="text-xs text-warning-fg">
                          {t(memorySegmentReasonKey(batch.error_code))}
                        </span>
                      )}
                    </TraceLine>
                  </summary>
                  <div className="rounded-radius-md bg-sunken p-space-base">
                    <BatchSources batch={batch} />
                  </div>
                </details>
              </li>
            ))}
          </ol>
        </TaskGroup>
      )}
    </Trace>
  )
}
