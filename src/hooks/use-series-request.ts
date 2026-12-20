import { useState } from 'react'
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import {
  imageSeries,
  type AssetInput,
  type ImageSeries,
  type SeriesRow,
  type SeriesRun,
  type SeriesSheet,
  type SeriesSummary,
} from '@/api/image-series'
import { artworkKeys } from '@/hooks/artwork-keys'
import { imageOwner } from '@/hooks/use-image-generation-request'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { createSubmissionIds } from '@/lib/submission-ids'
import { useAuthStore } from '@/stores/auth'

const read = {
  retry: false,
  gcTime: 0,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
} as const
const write = {
  retry: false,
  gcTime: 0,
  networkMode: 'always',
  meta: { errorFeedback: MutationErrorFeedback.Local },
} as const
function library(owner: string, work: string) {
  return [...artworkKeys.all(owner), 'series', work] as const
}
function detail(owner: string, work: string, id: string) {
  return [...library(owner, work), 'sheet', id] as const
}
function live(owner: string) {
  return owner === imageOwner(useAuthStore.getState())
}
export function refreshSeriesWork(
  client: QueryClient,
  owner: string,
  work: string,
) {
  if (!live(owner)) return
  void client.invalidateQueries({
    queryKey: artworkKeys.all(owner),
    predicate: ({ queryKey: key }) =>
      key[2] === 'list' ||
      (key[2] === 'detail' &&
        key[3] === work &&
        (key.length === 4 || key[4] === 'versions' || key[4] === 'impact')),
  })
}
type LibraryAction =
  | { action: 'create'; template: string; copy?: SeriesSheet }
  | { action: 'remove'; item: SeriesSummary }
export function useSeriesLibrary(work: string, enabled: boolean) {
  const owner = useAuthStore(imageOwner)
  const client = useQueryClient()
  const key = library(owner, work)
  const [ids] = useState(() => createSubmissionIds<LibraryAction>())
  const list = useQuery({
    ...read,
    enabled,
    queryKey: key,
    queryFn: ({ signal }) => imageSeries.list(work, signal),
  })
  const mutation = useMutation({
    ...write,
    mutationKey: [...key, 'write'],
    mutationFn: async (cmd: LibraryAction) => {
      if (!enabled || !live(owner)) throw Error('session_changed')
      const request = ids.request(cmd)
      if (cmd.action === 'create')
        return imageSeries.create(work, cmd.template, request, cmd.copy)
      await imageSeries.remove(work, cmd.item, request)
      return null
    },
    onSuccess: (data, cmd) => {
      ids.confirm(cmd)
      if (!live(owner)) return
      if (data) client.setQueryData(detail(owner, work, data.id), data)
      refreshSeriesWork(client, owner, work)
    },
    onSettled: () => {
      if (live(owner))
        void client.invalidateQueries({ queryKey: key, exact: true })
    },
  })
  return { owner, list, mutation }
}
type AssetAction = { pin: AssetInput } | { remove: string }
export function useProjectAssets(work: string, enabled = true) {
  const owner = useAuthStore(imageOwner)
  const client = useQueryClient()
  const key = [...artworkKeys.all(owner), 'project-assets', work]
  const [ids] = useState(() => createSubmissionIds<AssetAction>())
  const list = useQuery({
    ...read,
    enabled,
    queryKey: key,
    queryFn: ({ signal }) => imageSeries.assets(work, signal),
  })
  const mutation = useMutation({
    ...write,
    mutationKey: [...key, 'write'],
    mutationFn: async (cmd: AssetAction) => {
      if (!enabled || !live(owner)) throw Error('session_changed')
      const request = ids.request(cmd)
      if ('pin' in cmd) return imageSeries.pin(work, cmd.pin, request)
      await imageSeries.unpin(work, cmd.remove, request)
      return null
    },
    onSuccess: (_, cmd) => {
      ids.confirm(cmd)
      refreshSeriesWork(client, owner, work)
    },
    onSettled: () => {
      if (live(owner)) void client.invalidateQueries({ queryKey: key })
    },
  })
  return { list, mutation }
}
export function useSeriesRecord(work: string, id: string) {
  const owner = useAuthStore(imageOwner)
  return useQuery({
    ...read,
    staleTime: Infinity,
    structuralSharing: false,
    queryKey: detail(owner, work, id),
    queryFn: ({ signal }) => imageSeries.get(work, id, signal),
  })
}
export function useSeriesSave(previous: ImageSeries) {
  const owner = useAuthStore(imageOwner)
  const client = useQueryClient()
  const key = detail(owner, previous.artwork_id, previous.id)
  return useMutation({
    ...write,
    mutationKey: [...key, 'save'],
    mutationFn: async (next: SeriesSheet) => {
      if (!live(owner)) throw Error('session_changed')
      return imageSeries.save(previous, next)
    },
    onSuccess: (data, sheet) => {
      if (!live(owner)) return
      // Keep immutable local references. Server-side JSON ordering is not a change.
      client.setQueryData(key, { ...data, sheet }, { updatedAt: Date.now() })
      void client.invalidateQueries({
        queryKey: library(owner, data.artwork_id),
        exact: true,
      })
    },
  })
}

// Immutable value maps get opaque handles. Row labels and checks never
// invalidate the proof, and private text never becomes query-key material.
const handles = new WeakMap<object, number>()
let nextHandle = 0
function handle(value: object) {
  let key = handles.get(value)
  if (!key) {
    key = ++nextHandle
    handles.set(value, key)
  }
  return key
}
export function proofInputs(row: SeriesRow) {
  return [
    row.id,
    handle(row.values),
    handle(row.positions),
    handle(row.overrides),
    handle(row.products),
    handle(row.visibility),
    row.background_id,
  ]
}
export function useSeriesProofs(
  saved: ImageSeries,
  active: string,
  visible: ReadonlySet<string>,
  ready: boolean,
  all: boolean,
) {
  const owner = useAuthStore(imageOwner)
  const { artwork_id: work, id, revision } = saved
  const base = [...detail(owner, work, id), 'proof']
  const client = useQueryClient()
  const ordered = [...saved.sheet.rows].sort(
    (a, b) =>
      Number(b.id === active) - Number(a.id === active) ||
      b.selected.length - a.selected.length,
  )
  const results = useQueries({
    queries: ordered.map((row) => ({
      ...read,
      queryKey: [...base, ...proofInputs(row)],
      enabled:
        ready &&
        (row.id === active ||
          visible.has(row.id) ||
          all ||
          row.selected.length > 0),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        imageSeries.plan(work, id, revision, row.id, signal),
      staleTime: 25 * 60_000,
      refetchInterval: 26 * 60_000,
    })),
  })
  return {
    proofs: new Map(ordered.map((row, i) => [row.id, results[i]])),
    refresh: () => client.invalidateQueries({ queryKey: base }),
  }
}
export function ongoing(state: SeriesRun['state']) {
  return state === 'queued' || state === 'running'
}
function summary({ id, state, revision, created_at }: SeriesRun) {
  return { id, state, revision, created_at }
}
type Submit = { plans: Record<string, string> } | { run: string; row: string }
export function useSeriesRun(saved: ImageSeries, runId?: string) {
  const { id, artwork_id: work } = saved
  const owner = useAuthStore(imageOwner)
  const client = useQueryClient()
  const key = detail(owner, work, id)
  const [ids] = useState(() => createSubmissionIds<unknown>())
  const status = useQuery({
    ...read,
    queryKey: [...key, 'run', runId],
    enabled: !!runId,
    queryFn: ({ signal }) => imageSeries.status(work, id, runId!, signal),
    refetchInterval: (query) =>
      query.state.data && ongoing(query.state.data.state) && !query.state.error
        ? 1200
        : false,
  })
  function remember(run: SeriesRun) {
    if (!live(owner)) return
    client.setQueryData<ImageSeries>(
      key,
      (prev) =>
        prev && {
          ...prev,
          runs: [summary(run), ...prev.runs.filter((r) => r.id !== run.id)]
            .slice(0, 50)
            .sort((a, b) => b.created_at.localeCompare(a.created_at)),
        },
    )
  }
  const mutation = useMutation({
    ...write,
    mutationKey: [...key, 'submit'],
    mutationFn: async (cmd: Submit) => {
      if (!live(owner)) throw Error('session_changed')
      const request = ids.request([saved.revision, cmd])
      return 'plans' in cmd
        ? imageSeries.start(saved, cmd.plans, request)
        : imageSeries.retry(work, id, cmd.run, cmd.row, request)
    },
    onSuccess: async (run, cmd) => {
      ids.confirm([saved.revision, cmd])
      if (!live(owner)) return
      const record = [...key, 'run', run.id]
      await client.cancelQueries({ queryKey: record })
      if (!live(owner)) return
      client.setQueryData(record, run)
      remember(run)
    },
  })
  const pack = useMutation({
    ...write,
    mutationKey: [...key, 'export'],
    mutationFn: ({
      run,
      versions,
      kind,
    }: {
      run: SeriesRun
      versions: string[]
      kind: 'zip' | 'png'
    }) => {
      if (!live(owner)) throw Error('session_changed')
      return imageSeries.pack(work, id, run, versions, kind)
    },
  })
  return { owner, status, mutation, pack, remember }
}
