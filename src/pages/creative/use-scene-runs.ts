import { useEffect, useRef } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { newId } from '@/api/creative'
import {
  isActive,
  sceneRuns,
  type Offer,
  type HistoryFilter,
  type SceneRun,
  type Command,
  type Selection,
} from '@/api/creative-runs'
import { useSession } from './session'

type Feed = Awaited<ReturnType<typeof sceneRuns.recent>>
const feedKey = (owner: string, pid: string, bid: string) =>
  ['creative', owner, 'scene-runs', pid, bid] as const

export function useRunFeed() {
  const { owner, pid, data, caps, assets, library } = useSession()
  const branch = data.revision.branch_id
  const feed = useQuery({
    queryKey: feedKey(owner, pid, branch),
    queryFn: ({ signal }) => sceneRuns.recent(pid, branch, signal),
    enabled: !!caps.production,
    retry: false,
    refetchInterval: (q) => (q.state.data?.items.some(isActive) ? 1500 : false),
  })
  useEffect(() => {
    const fresh = feed.data?.assets.filter((asset) => !library.has(asset.id))
    if (fresh?.length) assets(fresh)
  }, [feed.data, library, assets])
  return feed
}
export type RunFeed = ReturnType<typeof useRunFeed>

export function useArchive(filter: HistoryFilter) {
  const { owner, pid, data, caps } = useSession()
  const branch = data.revision.branch_id
  return useQuery({
    queryKey: [...feedKey(owner, pid, branch), 'history', filter],
    queryFn: ({ signal }) => sceneRuns.history(pid, branch, filter, signal),
    enabled: !!caps.production,
    retry: false,
  })
}

// The live feed is bounded. Only load an older receipt when explicitly selected.
export function useArchivedRun(id?: string) {
  const { owner, pid, data, caps, assets, library } = useSession()
  const branch = data.revision.branch_id
  const query = useQuery({
    queryKey: [...feedKey(owner, pid, branch), 'receipt', id],
    queryFn: ({ signal }) => sceneRuns.archived(pid, branch, id!, signal),
    enabled: !!caps.production && !!id,
    retry: false,
    refetchInterval: (q) =>
      q.state.data && isActive(q.state.data.run) ? 1500 : false,
  })
  useEffect(() => {
    const fresh = query.data?.assets.filter((a) => !library.has(a.id))
    if (fresh?.length) assets(fresh)
  }, [query.data, library, assets])
  return query
}
export function useRunModels() {
  const { owner, caps } = useSession()
  return useQuery({
    queryKey: ['creative', owner, 'scene-models'],
    queryFn: ({ signal }) => sceneRuns.models(signal),
    enabled: !!caps.production,
    retry: false,
  })
}

type Request =
  | { action: 'quote'; selection: Selection }
  | { action: 'start'; offer: Offer; count: number; repeat: boolean }
  | { action: Command; run: SceneRun; count?: number; repeat?: boolean }
export function useRunActions() {
  const { owner, pid, data } = useSession()
  const client = useQueryClient()
  const lock = useRef(false)
  const key = feedKey(owner, pid, data.revision.branch_id)
  const op = useMutation({
    retry: false,
    gcTime: 0,
    networkMode: 'always',
    mutationFn: async (req: Request): Promise<Offer | SceneRun> => {
      if (req.action === 'quote')
        return sceneRuns.quote(pid, req.selection, newId())
      if (req.action === 'start')
        return sceneRuns.start(pid, req.offer, req.count, req.repeat)
      return sceneRuns.control(
        pid,
        req.run,
        req.action,
        newId(),
        req.count,
        req.repeat,
      )
    },
    onSuccess: async (item) => {
      if ('plan' in item) return
      await client.cancelQueries({ queryKey: key })
      client.setQueryData<Feed>(key, (old) => ({
        items: [
          item,
          ...(old?.items ?? []).filter((row) => row.id !== item.id),
        ].slice(0, 24),
        assets: old?.assets ?? [],
      }))
    },
    onSettled: (result) => {
      lock.current = false
      if (!result || !('plan' in result))
        void client.invalidateQueries({ queryKey: key })
    },
  })
  const send = (request: Request, done: (item: Offer | SceneRun) => void) => {
    if (lock.current) return
    lock.current = true
    op.mutate(request, { onSuccess: done })
  }
  return { send, pending: op.isPending, error: op.error, reset: op.reset }
}
