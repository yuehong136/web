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
import { teamKeys, teams } from '@/api/creative-team'
import { creative } from '@/api/creative'
import { useTeam, type BranchTeam } from './use-team'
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
import { piece } from './character'
import { indexCut, type Library } from './timeline'

type Context = Space & {
  team: BranchTeam
  caps: StudioCapabilities
  data: Snapshot
  start?: Start
  store: DeskStore
  audio: StudioAudio
  library: Library
  assets: (incoming: Asset[]) => void
  reload: () => Promise<void>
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
  const { owner, pid, sharedBranch } = space
  const team = useTeam(
    { owner, pid, bid: data.revision.branch_id },
    !!caps.collaboration,
    data.revision.id,
  )
  const cache = useQueryClient()
  const [session] = useState(() => {
    const key = sharedBranch
      ? teamKeys.memberCut({ owner, pid, bid: sharedBranch })
      : keyOf(owner, pid, bid)
    const images = libraryOf(data.assets)
    const forearm = data.revision.document.board.layers.find(
      (l) => l.asset_id && piece(images.get(l.asset_id)) === 'hand',
    )
    const character =
      start?.mode === 'character' ||
      (!start &&
        !sharedBranch &&
        forearm &&
        data.revision.document.board.layers.length === 8)
    const mode = character ? 'board' : start?.mode
    const view =
      mode === 'board' || mode === 'story' || mode === 'cut'
        ? mode
        : (caps.production || sharedBranch) &&
            (mode === 'scenes' ||
              (!mode && data.revision.document.book?.episodes.length))
          ? 'scenes'
          : undefined
    const store = createDesk(
      data.revision,
      () => libraryOf(cache.getQueryData<Snapshot>(key)?.assets ?? data.assets),
      view,
    )
    if (character && forearm)
      store.setState({ layer: forearm.id, left: false, right: 'layers' })
    if (mode === 'board' && !character && !sharedBranch && !start?.transfer) {
      const figure = data.revision.document.board.layers.findLast((l) => {
        const origin = l.asset_id ? images.get(l.asset_id)?.origin : undefined
        return origin?.kit === 'stage-frame/1' && origin.piece === 'figure'
      })
      if (figure) store.setState({ layer: figure.id, right: 'layers' })
    }
    if (mode === 'agent' || mode === 'recipe')
      store.getState().inspect(mode, true)
    const transfer = start?.transfer
    if (
      transfer &&
      transfer.base === data.revision.id &&
      !sharedBranch &&
      caps.skills &&
      caps.shoots &&
      caps.media
    ) {
      store.setState({
        directing: true,
        crafting: true,
        playing: false,
        ...(mode === 'board'
          ? { layer: transfer.target }
          : { focus: transfer.target, frame: transfer.frame }),
      })
    }
    if (start?.partial) store.setState({ failure: 'partialImport' })
    const update = (fn: (s: Snapshot) => Snapshot) => {
      cache.setQueryData<Snapshot>(key, (old) => (old ? fn(old) : old))
      if (sharedBranch) return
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
      sharedBranch,
      start,
      update,
      audio: new StudioAudio(),
      store,
      assets,
      reload: async () => {
        const before = store.getState().doc
        const next = sharedBranch
          ? await teams.open({ owner, pid, bid: sharedBranch })
          : await creative.open(pid, bid)
        if (store.getState().doc !== before || store.getState().committing)
          throw new Error('revision_changed')
        cache.setQueryData(key, next)
        store.getState().reset(next.revision)
      },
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
    () => ({ ...session, data, caps, team, library: libraryOf(data.assets) }),
    [session, data, caps, team],
  )
  return <Session.Provider value={value}>{children}</Session.Provider>
}
