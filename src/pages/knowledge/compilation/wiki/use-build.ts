import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  compilationAPI,
  type CompilationKind,
} from '@/api/knowledge-compilation'
import { TaskStatus, useFetchDocumentList } from '@/hooks/use-document-request'
import {
  assignedGroups,
  compilationKeys,
  useCompilationTask,
} from '@/hooks/use-knowledge-compilation'
import { useSharedModelOwner } from '@/hooks/model-owner'

export type BuildState =
  | 'none'
  | 'running'
  | 'stopped'
  | 'failed'
  /** Finished, but the results were removed with a document they came from. */
  | 'gone'
  | 'stale'
  | 'done'

// The server keeps a stopped build as a failed one with this message.
const STOPPED = /^Pause requested/
const NO_SOURCES = /No eligible parsed documents/

const isRunning = (progress?: number) =>
  typeof progress === 'number' && progress >= 0 && progress < 1

export function readBuild({
  progress,
  message = '',
  empty,
  changed,
}: {
  progress?: number
  message?: string
  empty: boolean
  changed: number
}): BuildState {
  if (typeof progress !== 'number')
    return empty ? 'none' : changed > 0 ? 'stale' : 'done'
  if (progress < 0) return STOPPED.test(message) ? 'stopped' : 'failed'
  if (isRunning(progress)) return 'running'
  if (empty) return 'gone'
  return changed > 0 ? 'stale' : 'done'
}

/** The documents, latest first, and the rules that write a wiki from them. */
function useSources(id: string, withRules: boolean, page_size?: number) {
  const shared = useSharedModelOwner()
  const list = useFetchDocumentList({
    knowledgeBaseId: id,
    orderby: 'update_time',
    page_size,
  })
  const rules = useQuery({
    queryKey: compilationKeys.groups(),
    queryFn: compilationAPI.groups,
    enabled: withRules && !shared,
    retry: false,
  })
  return {
    ...list,
    isLoading: list.isLoading || rules.isLoading,
    parsed: list.documents.filter(
      ({ run, status }) => run === TaskStatus.DONE && status === '1',
    ),
    wikiGroups: rules.data?.groups.filter(({ scope }) => scope === 'dataset'),
  }
}

/**
 * Whether documents may have results of their own, structures and summaries,
 * which are there to be searched without any wiki. Undefined until it is known.
 */
export function useDocumentResults(id: string) {
  const sources = useSources(id, true, 100)
  const { documents, total, parsed, wikiGroups } = sources
  if (sources.isLoading) return undefined
  // Not every document could be looked at: better to offer the search.
  if (sources.isError || total > documents.length) return true
  return parsed.some(
    ({ pipeline_id, parser_config }) =>
      !!pipeline_id ||
      assignedGroups(parser_config).some(
        (group) => !wikiGroups?.some(({ id }) => id === group),
      ),
  )
}

/** Wiki eligibility also depends on a document's saved pipeline. Only
 * the server can compare it with all published article sources. */
function useChangedSources(id: string, kind: CompilationKind, since?: number) {
  const { parsed } = useSources(kind === 'skill' ? id : '', false)
  const changes = useQuery({
    queryKey: compilationKeys.result(id, 'wiki-sources'),
    enabled: kind === 'artifact',
    queryFn: ({ signal }) => compilationAPI.wikiAlteration(id, signal),
    retry: false,
    gcTime: 0,
  })
  if (kind === 'skill')
    return {
      changed: since
        ? parsed.filter(({ update_time }) => update_time > since).length
        : 0,
    }
  const delta = changes.isError ? undefined : changes.data
  return {
    changed: delta ? delta.newly_uploaded + delta.removed : 0,
    delta,
    changes,
  }
}

/**
 * Reads the results again when a build ends. Until they are here a finished
 * build still counts as running: what is on screen is from before it.
 */
function useFreshResults(
  id: string,
  kind: CompilationKind,
  running: boolean,
  finished?: string,
) {
  const client = useQueryClient()
  const [building, setBuilding] = useState<CompilationKind | null>(null)
  if (running && building !== kind) setBuilding(kind)
  // A short build, or one started elsewhere, can be over when it is first seen.
  const [seen, setSeen] = useState<{ [kind in CompilationKind]?: string }>({})
  if (finished !== undefined && seen[kind] !== finished) {
    setSeen({ ...seen, [kind]: finished })
    if (finished && seen[kind] !== undefined) setBuilding(kind)
  }
  const outdated = building === kind
  useEffect(() => {
    if (running || !outdated) return
    let current = true
    void client
      .invalidateQueries({ queryKey: compilationKeys.results(id) })
      .finally(() => {
        if (current) setBuilding(null)
      })
    return () => {
      current = false
    }
  }, [client, id, outdated, running])
  return outdated
}

/** The last build of the wiki or the skills, and what can be done about it. */
export function useBuild(id: string, kind: CompilationKind, empty: boolean) {
  const { trace, submit } = useCompilationTask(id, kind)
  const { changed, changes, delta } = useChangedSources(
    id,
    kind,
    trace.data?.create_time,
  )
  const progress = trace.data?.progress
  const outdated = useFreshResults(
    id,
    kind,
    isRunning(progress),
    trace.data && (progress === 1 ? trace.data.id : ''),
  )
  return {
    kind,
    trace,
    submit,
    changes,
    delta,
    changed,
    empty,
    progress,
    state:
      outdated && progress === 1
        ? ('running' as const)
        : readBuild({
            progress,
            message: trace.data?.progress_msg,
            empty,
            changed,
          }),
    noSources: delta
      ? delta.eligible_doc_ids.length === 0
      : NO_SOURCES.test(trace.data?.progress_msg ?? ''),
    builtAt: progress === 1 ? trace.data?.update_time : undefined,
  }
}
export type Build = ReturnType<typeof useBuild>
