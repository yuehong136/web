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
  if (typeof progress !== 'number') return empty ? 'none' : 'done'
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

/** Parsed documents a build reads that have changed since the last one began. */
function useChangedSources(id: string, kind: CompilationKind, since?: number) {
  const { parsed, wikiGroups } = useSources(id, kind === 'artifact')
  if (!since) return 0
  return parsed.filter(
    ({ update_time, parser_config }) =>
      update_time > since &&
      (kind === 'skill' ||
        assignedGroups(parser_config).some(
          (group) => !wikiGroups || wikiGroups.some(({ id }) => id === group),
        )),
  ).length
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
  const changed = useChangedSources(id, kind, trace.data?.create_time)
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
    noSources: NO_SOURCES.test(trace.data?.progress_msg ?? ''),
    builtAt: progress === 1 ? trace.data?.update_time : undefined,
  }
}
export type Build = ReturnType<typeof useBuild>
