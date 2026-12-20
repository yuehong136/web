import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useStore } from 'zustand'
import type {
  Asset,
  Snapshot,
  StudioCapabilities,
} from '@/api/creative-document'
import { jobs, pending } from '@/api/creative-jobs'
import { keyOf } from './common'
import {
  createDesk,
  libraryOf,
  liveDocument,
  type DeskState,
  type DeskStore,
} from './desk'
import type { Start } from './launch'
import type { Space } from './media'
import { StudioAudio } from './studio-audio'
import { indexCut, type Library } from './timeline'

type Context = Space & {
  caps: StudioCapabilities
  data: Snapshot
  start?: Start
  store: DeskStore
  audio: StudioAudio
  library: Library
  assets: (incoming: Asset[]) => void
  update: (fn: (snapshot: Snapshot) => Snapshot) => void
  jobKey: readonly string[]
}

const Session = createContext<Context | null>(null)
export function useSession() {
  const value = useContext(Session)
  if (!value) throw new Error('Studio session unavailable')
  return value
}
export function useDesk<T>(select: (state: DeskState) => T) {
  const { store } = useSession()
  return useStore(store, select)
}
export function useTimeline() {
  const doc = useDesk(liveDocument)
  const { library } = useSession()
  return useMemo(() => indexCut(doc, library), [doc, library])
}

export function useJobs() {
  const { pid, data, jobKey } = useSession()
  return useQuery({
    queryKey: jobKey,
    queryFn: ({ signal }) => jobs.list(pid, data.revision.branch_id, signal),
    retry: false,
    refetchInterval: (q) => (q.state.data?.some(pending) ? 1600 : false),
  })
}

export function SessionProvider({
  children,
  data,
  caps,
  space,
  bid,
  start,
}: {
  children: ReactNode
  data: Snapshot
  caps: StudioCapabilities
  space: Space
  bid?: string
  start?: Start
}) {
  const { owner, pid } = space
  const cache = useQueryClient()
  const [session] = useState(() => {
    const key = keyOf(owner, pid, bid)
    const mode = start?.mode
    const view =
      mode === 'board' || mode === 'story' || mode === 'cut'
        ? mode
        : caps.production &&
            (mode === 'scenes' ||
              (!mode && data.revision.document.book?.episodes.length))
          ? 'scenes'
          : undefined
    const store = createDesk(
      data.revision,
      () => libraryOf(cache.getQueryData<Snapshot>(key)?.assets ?? data.assets),
      view,
    )
    if (mode === 'agent' || mode === 'recipe')
      store.getState().inspect(mode, true)
    if (start?.partial) store.setState({ failure: 'partialImport' })
    const update = (fn: (s: Snapshot) => Snapshot) => {
      cache.setQueryData<Snapshot>(key, (old) => (old ? fn(old) : old))
      void cache.invalidateQueries({
        queryKey: ['creative', owner, 'projects'],
        refetchType: 'none',
      })
      if (bid)
        void cache.invalidateQueries({
          queryKey: keyOf(owner, pid),
          refetchType: 'none',
        })
    }
    function assets(incoming: Asset[]) {
      if (!incoming.length) return
      const ids = new Set(incoming.map((a) => a.id))
      update((current) => ({
        ...current,
        assets: [...incoming, ...current.assets.filter((a) => !ids.has(a.id))],
      }))
    }
    return {
      owner,
      pid,
      start,
      update,
      audio: new StudioAudio(),
      store,
      assets,
      jobKey: [
        'creative',
        owner,
        'jobs',
        pid,
        data.revision.branch_id,
      ] as const,
    }
  })
  useEffect(() => {
    const { store, audio } = session
    const unsubscribe = store.subscribe((state, before) => {
      if (state.playing && !before.playing) {
        audio.claim()
        const doc = liveDocument(state)
        if (
          doc.audio.length ||
          doc.clips.some((c) => c.script?.lines.some((l) => l.voice))
        )
          audio.unlock()
      }
    })
    const stop = () => {
      if (document.hidden) audio.claim()
    }
    document.addEventListener('visibilitychange', stop)
    return () => {
      document.removeEventListener('visibilitychange', stop)
      unsubscribe()
      audio.release()
    }
  }, [session])
  const value = useMemo(
    () => ({ ...session, data, caps, library: libraryOf(data.assets) }),
    [session, data, caps],
  )
  return <Session.Provider value={value}>{children}</Session.Provider>
}
