import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useStore } from 'zustand'
import { PanelRightClose, PanelRightOpen, RotateCw } from 'lucide-react'
import type { Feedback, ScreenInfo, Screening } from '@/api/creative-reviews'
import { useQuery } from '@tanstack/react-query'
import { Problem, Tool, useText } from './common'
import { useObjectUrl } from './media'
import { NotesDock, type Discussion } from './screening-notes'
import { groupNotes, hasDraft, reviewStatus } from './screening-model'
import { ScreeningPlayer } from './screening-player'
import styles from './screening-space.css?inline'

export function ReviewState({ state }: { state: ScreenInfo['state'] }) {
  const tx = useText()
  return (
    <span className="rv-state" data-state={state}>
      {tx(reviewStatus[state])}
    </span>
  )
}
export function ScreeningShell({ children }: { children: ReactNode }) {
  return (
    <div className="rv-root">
      <style>{styles}</style>
      {children}
    </div>
  )
}
type Content = {
  key: readonly string[]
  load: (signal: AbortSignal) => Promise<Blob>
}
function useFilm(content?: Content) {
  const query = useQuery({
    queryKey: content?.key ?? ['studio-screen', 'empty'],
    queryFn: ({ signal }) => content!.load(signal),
    enabled: !!content,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    gcTime: 0,
  })
  return { query, url: useObjectUrl(content ? query.data : undefined) }
}
type Pager = Omit<Discussion, 'roots' | 'replies'> & {
  screen: ScreenInfo & { notes: Feedback[] }
  primary: Content
  reference?: Content & { screen: Screening }
  name?: string
  track?: string
  onRead?: () => void
  onMarkDifference?: () => void
  tabs?: ReactNode
  handoff?: ReactNode
  listing?: boolean
  pendingList?: boolean
  panel?: ReactNode
  note?: ReactNode
  tools?: ReactNode
}
export function ScreeningSpace({
  primary,
  reference,
  screen,
  store,
  track,
  tabs,
  tools,
  panel,
  handoff,
  listing,
  pendingList,
  note,
  onRead,
  onMarkDifference,
  name,
  ...features
}: Pager) {
  const tx = useText()
  const target = reference && name ? tx('rvSideB') + ' · ' + name : undefined
  const { roots, replies } = useMemo(
    () => groupNotes(screen.notes),
    [screen.notes],
  )
  const main = useFilm(primary),
    second = useFilm(reference)
  const [folded, fold] = useState(false)
  const draft = useStore(store, hasDraft) || !!pendingList
  useEffect(() => {
    if (!draft) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [draft])
  const notes = useRef<{ reset: () => void; focus: () => void }>(null)
  const reveal = () => {
    fold(false)
    onRead?.()
  }
  const ink = useEffectEvent(reveal)
  useEffect(
    () =>
      store.subscribe((s, before) => {
        if (s.marks.length > before.marks.length) ink()
      }),
    [store],
  )
  const choose = (n: Feedback) => {
    store.getState().jump(n)
    notes.current?.reset()
    reveal()
  }
  const err = main.query.error ?? second.query.error
  const ready = !!main.url && (!reference || !!second.url)
  return (
    <div
      className="rv-layout"
      data-folded={folded}
      data-threads={!panel && !listing && roots.length > 0}
    >
      {err ? (
        <div className="rv-loading">
          <Problem reason={err}>
            <Tool
              label={tx('rvRetry')}
              onClick={() =>
                void (main.query.error ? main : second).query.refetch()
              }
            >
              <RotateCw />
            </Tool>
          </Problem>
        </div>
      ) : !ready ? (
        <output className="rv-loading">{tx('loadingMedia')}</output>
      ) : (
        <ScreeningPlayer
          key={reference?.screen.id}
          reel={{ source: main.url!, screen, name: target }}
          other={
            reference && second.url
              ? {
                  source: second.url,
                  screen: reference.screen,
                  name:
                    tx('rvSideA') +
                    ' · ' +
                    tx('vLabel', { n: reference.screen.number }),
                }
              : undefined
          }
          roots={roots}
          choose={choose}
          track={track}
          store={store}
          edit={features.edit}
          focusNote={() => {
            fold(false)
            onMarkDifference?.()
            requestAnimationFrame(() => notes.current?.focus())
          }}
        >
          {tools}
          <Tool
            label={tx(folded ? 'rvOpenDock' : 'rvCloseDock')}
            active={!folded}
            onClick={() => fold(!folded)}
          >
            {folded ? <PanelRightOpen /> : <PanelRightClose />}
          </Tool>
        </ScreeningPlayer>
      )}
      <aside
        className="rv-side"
        data-list={!!listing}
        hidden={folded}
        aria-label={tx('rvScreenDesk')}
      >
        {tabs ?? <h2 className="rv-side-title">{tx('rvNotes')}</h2>}
        {note}
        <div className="rv-notes-host" hidden={!!panel || listing}>
          <NotesDock
            ref={notes}
            reveal={reveal}
            discussion={{ ...features, screen, store, roots, replies, target }}
          />
        </div>
        {panel}
        {handoff && (
          <div className="rv-notes-host" hidden={!listing}>
            {handoff}
          </div>
        )}
      </aside>
    </div>
  )
}
