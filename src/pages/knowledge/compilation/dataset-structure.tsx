import { GraphSearch, useGraphSearch } from './graph-search'
import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { FileText, RefreshCw, Trash2, FileDiff } from 'lucide-react'
import {
  compilationAPI,
  type DatasetStructureKind,
} from '@/api/knowledge-compilation'
import type { DatasetStructureJob } from '@/api/knowledge-index'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { ROUTES } from '@/constants'
import {
  compilationKeys,
  useCompilationTask,
  useSourceChanges,
} from '@/hooks/use-knowledge-compilation'
import { Feedback } from './common'
import { BuildLogSheet, progressPercent } from './wiki/build-progress'
import { Representation } from './representation'

const jobs = {
  graph: 'structure_graph',
  mindmap: 'structure_mindmap',
  timeline: 'timeline',
  session_graph: 'session_graph',
  session_essence: 'session_essence',
} as const satisfies Record<DatasetStructureKind, DatasetStructureJob>
const kinds = Object.keys(jobs) as DatasetStructureKind[]

function useStructureTask(id: string, job: DatasetStructureJob) {
  const client = useQueryClient()
  const { trace, submit } = useCompilationTask(id, job)
  const progress = trace.data?.progress
  const running = typeof progress === 'number' && progress >= 0 && progress < 1
  const finished = progress === 1 ? trace.data?.id : ''
  const seen = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (!trace.isSuccess) return
    if (finished && seen.current !== undefined && finished !== seen.current) {
      void client.invalidateQueries({
        queryKey: compilationKeys.result(id, 'structure'),
      })
    }
    seen.current = finished
  }, [client, id, trace.isSuccess, finished])
  return { trace, submit, running }
}

function StructureActions({
  id,
  kind,
  label,
  hasData,
  onCleared,
}: {
  id: string
  kind: DatasetStructureKind
  label: string
  hasData: boolean
  onCleared: () => void
}) {
  const { t } = useTranslation()
  const sources = useSourceChanges(
    id,
    kind === 'session_graph' || kind === 'session_essence' ? undefined : kind,
  )
  const selected = useStructureTask(id, jobs[kind])
  const all = useStructureTask(id, 'structure')
  const active = all.running ? all : selected
  const [confirmation, ask] = useState<{ task?: string } | null>(null)
  const pending = selected.submit.isPending || all.submit.isPending
  const unavailable = !selected.trace.isSuccess || !all.trace.isSuccess
  const busy = pending || unavailable
  const failure = selected.trace.error ?? all.trace.error
  const latest =
    (all.trace.data?.create_time ?? 0) > (selected.trace.data?.create_time ?? 0)
      ? all
      : selected
  const current = active.running ? active : latest
  const log = current.trace.data
  const delta = sources.isSuccess ? sources.data : undefined
  const changed = delta && (delta.newly_uploaded > 0 || delta.removed > 0)
  const stopped = latest.trace.data?.progress_msg?.startsWith('Pause requested')
  if (failure)
    return (
      <Feedback
        error={failure}
        retry={() => {
          void selected.trace.refetch()
          void all.trace.refetch()
        }}
      />
    )
  return (
    <>
      <div className="flex min-w-0 flex-wrap items-center gap-space-xs">
        {!active.running && sources.isError && (
          <output className="flex items-center gap-space-xs text-sm text-fg-muted">
            {t('knowledge.compilation.structureComparisonFailed')}
            <Button
              size="sm"
              variant="ghost"
              disabled={sources.isFetching}
              onClick={() => void sources.refetch()}
            >
              {t('knowledge.common.retry')}
            </Button>
          </output>
        )}
        {!active.running && changed && (
          <output className="inline-flex items-center gap-space-xs text-sm text-fg-muted tabular-nums">
            <FileDiff className="size-icon-sm" aria-hidden />
            {t('knowledge.compilation.structureChanges', {
              added: delta.newly_uploaded,
              removed: delta.removed,
            })}
          </output>
        )}
        {log?.id && typeof log.progress === 'number' && (
          <BuildLogSheet
            key={log.id}
            progress={log.progress}
            message={log.progress_msg ?? ''}
            title={
              current === all
                ? t('knowledge.compilation.structureRunAll')
                : label
            }
          />
        )}
        {active.running ? (
          <>
            <output className="text-sm text-fg-muted">
              {all.running
                ? t('knowledge.compilation.structureRunAll')
                : t('knowledge.compilation.running')}{' '}
              · {progressPercent(active.trace.data?.progress ?? 0)}%
            </output>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => active.submit.mutate('stop')}
            >
              {t('knowledge.compilation.stop')}
            </Button>
          </>
        ) : (
          <>
            <Button
              size="sm"
              disabled={busy}
              onClick={() => selected.submit.mutate('run')}
            >
              {changed && hasData
                ? t('knowledge.compilation.structureUpdate')
                : t('knowledge.compilation.run')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => all.submit.mutate('run')}
            >
              {t('knowledge.compilation.structureAll')}
            </Button>
            {hasData && (
              <Button
                size="icon-sm"
                variant="ghost"
                disabled={busy}
                aria-label={t('knowledge.compilation.clear')}
                title={t('knowledge.compilation.clear')}
                onClick={() => ask({ task: selected.trace.data?.id })}
              >
                <Trash2 aria-hidden />
              </Button>
            )}
          </>
        )}
      </div>
      {!active.running && (latest.trace.data?.progress ?? 0) < 0 && (
        <output className="text-sm text-fg-muted">
          {stopped
            ? t('knowledge.compilation.buildStopped')
            : t('knowledge.compilation.buildFailed')}
        </output>
      )}
      <Feedback error={selected.submit.error ?? all.submit.error} />
      <ConfirmDialog
        open={!!confirmation}
        onOpenChange={(open) => {
          if (!open && !pending) ask(null)
        }}
        title={t('knowledge.compilation.structureClear', { type: label })}
        description={t('knowledge.compilation.structureClearNote')}
        confirmLabel={t('knowledge.compilation.clear')}
        variant="destructive"
        pending={pending}
        confirmDisabled={
          busy ||
          active.running ||
          confirmation?.task !== selected.trace.data?.id
        }
        onConfirm={() =>
          selected.submit.mutate('clear', {
            onSuccess: () => {
              ask(null)
              onCleared()
            },
          })
        }
      >
        <Feedback error={selected.submit.error} />
      </ConfirmDialog>
    </>
  )
}

export function DatasetStructure({ id }: { id: string }) {
  const { t } = useTranslation()
  const [params, change] = useSearchParams()
  const kind = kinds.find((key) => key === params.get('kind')) ?? 'graph'
  const options = {
    graph: t('knowledge.compilation.structureGraph'),
    mindmap: t('knowledge.compilation.mindMap'),
    timeline: t('knowledge.compilation.timeline'),
    session_graph: t('knowledge.compilation.structureChat'),
    session_essence: t('knowledge.compilation.summaryOutput'),
  }
  const client = useQueryClient()
  const filter = useGraphSearch(JSON.stringify([id, kind]))
  const query = useQuery({
    queryKey: [
      ...compilationKeys.result(id, 'structure', kind),
      filter.keywords,
    ],
    queryFn: ({ signal }) =>
      compilationAPI.datasetStructure(id, kind, signal, filter.keywords),
    retry: false,
    gcTime: 0,
  })
  const data = query.isSuccess ? query.data : undefined
  const sets = data?.templates ?? []
  const selected =
    sets.find((entry) => entry.template_id === params.get('template')) ??
    sets[0]
  const choose = (value: string, template?: string) => {
    const next = new URLSearchParams(params)
    next.set('kind', value)
    if (template) next.set('template', template)
    else next.delete('template')
    change(next)
  }
  return (
    <div
      className="scroll-area min-h-0 flex-1 overflow-y-auto"
      data-scroll-root="dataset-structures"
    >
      <div className="mx-auto grid max-w-5xl gap-space-lg p-space-md md:p-space-lg">
        <div className="flex min-w-0 flex-wrap items-center gap-space-sm border-b border-line pb-space-md">
          <div className="min-w-0 flex-1 basis-44 md:max-w-64">
            <SelectWithSearch
              ariaLabel={t('knowledge.compilation.structureKind')}
              value={kind}
              onChange={(value) => choose(value)}
              options={kinds.map((value) => ({ value, label: options[value] }))}
            />
          </div>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={t('knowledge.common.refresh')}
            disabled={query.isFetching}
            onClick={() =>
              void client.invalidateQueries({
                queryKey: compilationKeys.result(id, 'structure', kind),
              })
            }
          >
            <RefreshCw aria-hidden />
          </Button>
          <span className="hidden flex-1 md:block" />
          {data?.can_write === true && (
            <StructureActions
              key={JSON.stringify([id, kind])}
              onCleared={() => {
                filter.clear()
                if (params.has('template')) {
                  const next = new URLSearchParams(params)
                  next.delete('template')
                  change(next, { replace: true })
                }
              }}
              id={id}
              kind={kind}
              label={options[kind]}
              hasData={
                sets.some((row) => !row.document_preview) ||
                data.stale ||
                (!!filter.keywords && !selected)
              }
            />
          )}
        </div>
        <GraphSearch filter={filter} />
        {query.isPending ? (
          <output>{t('knowledge.common.loading')}</output>
        ) : query.isError ? (
          <Feedback error={query.error} retry={() => void query.refetch()} />
        ) : (
          <>
            {data?.stale && (
              <output className="text-sm text-fg-muted">
                {t('knowledge.compilation.structureStale')}
              </output>
            )}
            {selected ? (
              <div className="grid min-w-0 gap-space-md">
                {sets.length > 1 ? (
                  <SelectWithSearch
                    ariaLabel={t('knowledge.compilation.templateName')}
                    value={selected.template_id}
                    options={sets.map((entry) => ({
                      value: entry.template_id,
                      label: entry.template_name,
                    }))}
                    onChange={(template) => choose(kind, template)}
                  />
                ) : (
                  <h2 className="text-base font-medium break-words">
                    {selected.template_name}
                  </h2>
                )}
                {selected.document_preview && (
                  <p className="text-sm text-fg-muted">
                    {t('knowledge.compilation.structurePreview')}
                  </p>
                )}
                <Representation
                  key={JSON.stringify([
                    id,
                    kind,
                    selected.template_id,
                    filter.keywords,
                  ])}
                  graph={selected}
                  kind={selected.kind}
                  details={(item) =>
                    item.sources?.map(({ document_id, document_name }, i) => (
                      <Link
                        key={document_id}
                        className="inline-flex min-w-0 items-center gap-space-xs text-sm underline-offset-4 hover:underline"
                        to={
                          ROUTES.KNOWLEDGE +
                          '/' +
                          encodeURIComponent(id) +
                          '/documents/' +
                          encodeURIComponent(document_id) +
                          '/chunks'
                        }
                      >
                        <FileText className="size-4 shrink-0" aria-hidden />
                        <span className="truncate">
                          {document_name ||
                            t('knowledge.compilation.sourceNumber', {
                              number: i + 1,
                            })}
                        </span>
                      </Link>
                    ))
                  }
                />
              </div>
            ) : (
              !data?.stale && (
                <p className="text-sm text-fg-muted">
                  {filter.keywords
                    ? t('knowledge.compilation.graphNoMatch')
                    : data?.can_write
                      ? t('knowledge.compilation.structureEmpty')
                      : t('knowledge.compilation.empty')}
                </p>
              )
            )}
          </>
        )}
      </div>
    </div>
  )
}
