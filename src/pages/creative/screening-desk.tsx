import { lazy, Suspense, useEffect, useState } from 'react'
import { useStore } from 'zustand'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  BadgeCheck,
  Columns2,
  ClipboardList,
  Film,
  Link2,
  LocateFixed,
  MessageSquarePlus,
  MessagesSquare,
  Plus,
} from 'lucide-react'
import { APIError } from '@/api/client'
import { reviews, type Room, type Screening } from '@/api/creative-reviews'
import { teamKeys, type Scope } from '@/api/creative-team'
import type { Revision } from '@/api/creative-document'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { Tool, Problem, useText } from './common'
import { useDesk, useSession } from './session'
import { isDirty } from './desk'
import { indexCut } from './timeline'
import { useCaptionFile } from './scene-captions'
import { ScreeningSpace, ScreeningShell, ReviewState } from './screening-space'
import { createScreen, hasDraft, screeningLabel } from './screening-model'
import { NewScreening, type ReviewSeed } from './screening-new'
import { ScreeningLinks } from './screening-links'
import { ComparePanel } from './screening-delta'
import { DecisionPanel } from './screening-decision'
import styles from './screening-desk.css?inline'

type Props = {
  scope: Scope
  leave: () => void
  project: string
  branch: string
  head?: number
  save?: () => void
  seed?: ReviewSeed
  current?: Revision
  edit?: (screen: Screening, n: number) => void
  dirty?: (value: boolean) => void
}
type Context = Props & {
  items: Screening[]
  choose: (id: string) => void
  start: () => void
}
const Brief = lazy(() =>
  import('./screening-brief').then((m) => ({ default: m.ScreeningBrief })),
)
type Tab = 'rvNotes' | 'rvDetails' | 'rvDecision' | 'bfTab'
function Session({
  ctx,
  room,
  sync,
  offline,
}: {
  ctx: Context
  room: Room
  offline: boolean
  sync: () => Promise<unknown>
}) {
  const { scope, items, edit, current, dirty } = ctx
  const owner = room.role === 'owner'
  const tx = useText()
  const [store] = useState(() => createScreen(room.frames))
  const [tab, show] = useState<Tab>('rvNotes')
  const [ref, select] = useState('')
  const [compare, pair] = useState(false)
  const [links, share] = useState(false)
  const [next, guard] = useState<(() => void) | null>(null)
  const [enabled, visit] = useState(false)
  const [listDirty, markList] = useState(false)
  const [listBusy, setBusy] = useState(false)
  const draft = useStore(store, hasDraft) || listDirty
  const posting = useStore(store, (s) => s.posting)
  const canEdit = current?.id === room.revision_id && !!edit
  const track = useCaptionFile(
    current?.id === room.revision_id && room.kind === 'review'
      ? current.document.clips
      : undefined,
    true,
  )
  useEffect(() => {
    dirty?.(draft)
    return () => dirty?.(false)
  }, [draft, dirty])
  const eligible = items.filter((r) => r.kind === room.kind && r.id !== room.id)
  const baseline =
    eligible.find((r) => r.id === ref) ??
    eligible.find((r) => r.number < room.number) ??
    eligible[0]
  const previous = compare ? baseline : undefined
  const locked = room.state === 'approved' || room.state === 'published'
  const take = (fn: () => void) => {
    store.setState({ playing: false })
    if (posting || listBusy) return
    if (hasDraft(store.getState()) || listDirty) guard(() => fn)
    else fn()
  }
  const compareTo = (on: boolean) => {
    store.setState({ playing: false })
    pair(on)
    show(on ? 'rvDetails' : 'rvNotes')
  }
  const tabs: { value: Tab; icon: React.ReactNode; label: string }[] = [
    { value: 'rvNotes', label: tx('rvNotes'), icon: <MessagesSquare /> },
    ...(previous
      ? [
          {
            value: 'rvDetails' as const,
            label: tx('rvDetails'),
            icon: <Columns2 />,
          },
        ]
      : []),
    ...(owner
      ? [
          {
            value: 'bfTab' as const,
            label: tx('bfTab'),
            icon: <ClipboardList />,
          },
        ]
      : []),
    { value: 'rvDecision', label: tx('rvDecision'), icon: <BadgeCheck /> },
  ]
  return (
    <>
      <header className="rv-head">
        <Tool label={tx('rvExit')} onClick={() => take(ctx.leave)}>
          <ArrowLeft />
        </Tool>
        <div className="rv-title rv-wide">
          <h2 title={ctx.project}>{ctx.project}</h2>
          <small>{ctx.branch}</small>
        </div>
        <div className="rv-select">
          <SelectWithSearch
            ariaLabel={tx('rvVersion')}
            triggerClassName="px-space-sm"
            value={room.id}
            onChange={(id) => {
              if (id && id !== room.id) take(() => ctx.choose(id))
            }}
            options={items.map((r) => ({
              value: r.id,
              label: (
                <>
                  <span className="rv-full-name">
                    {screeningLabel(tx('vLabel', { n: r.number }), r.title)}
                  </span>
                  <span className="rv-short-id" title={r.title}>
                    {tx('rvShortNumber', { n: r.number })}
                  </span>
                </>
              ),
            }))}
          />
        </div>
        <ReviewState state={room.state} />
        <div className="rv-head-actions">
          {baseline && (
            <Tool
              label={tx('rvVers')}
              active={!!previous}
              onClick={() => compareTo(!previous)}
            >
              <Columns2 />
            </Tool>
          )}
          {owner && ctx.save && (
            <Tool label={tx('rvNew')} onClick={() => take(ctx.start)}>
              <Plus />
            </Tool>
          )}
          {owner && (
            <Button
              size="sm"
              variant="outline"
              aria-label={tx('rvInvite')}
              onClick={() => {
                store.setState({ playing: false })
                share(true)
              }}
            >
              <Link2 />
              <span className="rv-wide">{tx('rvInvite')}</span>
            </Button>
          )}
        </div>
      </header>
      <ScreeningSpace
        store={store}
        screen={room}
        edit={!locked}
        guest={false}
        name={tx('vLabel', { n: room.number })}
        primary={{
          key: teamKeys.delivery(scope, room.id),
          load: (signal) => reviews.media(scope, room, signal),
        }}
        reference={
          previous && {
            key: teamKeys.delivery(scope, previous.id),
            screen: previous,
            load: (signal) => reviews.media(scope, previous, signal),
          }
        }
        note={
          offline && (
            <div role="alert" className="rv-row rv-tip">
              {tx('rvDisconnected')}
              <Button variant="outline" size="sm" onClick={() => void sync()}>
                {tx('rvReconnect')}
              </Button>
            </div>
          )
        }
        tools={
          canEdit && (
            <Tool
              label={tx('reviewBack')}
              onClick={() => take(() => edit(room, store.getState().frame))}
            >
              <LocateFixed />
            </Tool>
          )
        }
        track={track}
        tabs={
          <div className="rv-tabs">
            <SegmentedControl
              size="sm"
              className="[&>button]:min-h-[var(--control-height-sm)] [&>button]:px-space-xs"
              aria-label={tx('rvView')}
              value={tab}
              onValueChange={(value) => {
                if (value === 'bfTab') visit(true)
                show(value)
              }}
              options={
                tabs.length > 3
                  ? tabs.map((t) => ({ ...t, icon: undefined }))
                  : tabs
              }
              fullWidth
            />
          </div>
        }
        listing={tab === 'bfTab' && owner}
        pendingList={listDirty}
        handoff={
          owner &&
          enabled && (
            <Suspense
              fallback={<output className="rv-loading">{tx('loading')}</output>}
            >
              <Brief
                scope={scope}
                room={room}
                jump={(n) => store.getState().jump(n)}
                dirty={markList}
                busy={setBusy}
                visible={tab === 'bfTab'}
              />
            </Suspense>
          )
        }
        panel={
          tab === 'rvDetails' && previous ? (
            <ComparePanel
              scope={scope}
              screen={room}
              reference={previous}
              options={eligible}
              pick={select}
              store={store}
            />
          ) : tab === 'rvDecision' ? (
            <DecisionPanel
              scope={scope}
              room={room}
              sync={sync}
              head={ctx.head}
              dirty={draft || posting || listBusy}
            />
          ) : undefined
        }
        onRead={() => show('rvNotes')}
        add={(body, key) => reviews.add(scope, room.id, body, key)}
        resolve={
          room.role === 'reviewer'
            ? undefined
            : (n) =>
                reviews.resolve(scope, room.id, n.id, !n.resolved, room.serial)
        }
        sync={sync}
      />
      {links && owner && (
        <ScreeningLinks
          scope={scope}
          room={room}
          sync={sync}
          close={() => share(false)}
        />
      )}
      <ConfirmDialog
        open={!!next}
        onOpenChange={(v) => {
          if (!v) guard(null)
        }}
        onConfirm={() => {
          guard(null)
          next?.()
        }}
        title={tx(listDirty ? 'bfChanged' : 'rvDiscardAsk')}
        description={tx(listDirty ? 'bfChangedTip' : 'rvDiscardTip')}
        confirmLabel={tx('rvDiscard')}
        cancelLabel={tx('rvResume')}
        variant="destructive"
      />
    </>
  )
}
function Active({ id, ctx }: { id: string; ctx: Context }) {
  const tx = useText()
  const cache = useQueryClient()
  const key = teamKeys.detail(ctx.scope, id)
  const room = useQuery({
    queryKey: key,
    queryFn: ({ signal }) =>
      reviews.room(ctx.scope, id, signal, cache.getQueryData<Room>(key)),
    retry: false,
    gcTime: 0,
    refetchInterval: 6000,
    refetchOnWindowFocus: 'always',
  })
  const sync = async () => {
    await room.refetch()
    await cache.invalidateQueries({
      queryKey: teamKeys.reviews(ctx.scope),
      exact: true,
    })
  }
  const revoked =
    room.error instanceof APIError &&
    [401, 403, 404, 410].includes(room.error.status)
  if (revoked || !room.data)
    return (
      <div className="rv-vacant">
        {room.error ? (
          <Problem reason={room.error}>
            <Button size="sm" onClick={() => void room.refetch()}>
              {tx('rvRetry')}
            </Button>
          </Problem>
        ) : (
          <output>{tx('rvWaiting')}</output>
        )}
        <Button size="sm" variant="outline" onClick={ctx.leave}>
          {tx('rvExit')}
        </Button>
      </div>
    )
  return (
    <Session ctx={ctx} room={room.data} sync={sync} offline={!!room.error} />
  )
}
export function ScreeningDesk(props: Props) {
  const { scope, save, seed } = props
  const tx = useText()
  const cache = useQueryClient()
  const key = teamKeys.reviews(scope)
  const list = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => reviews.list(scope, signal),
    retry: false,
    gcTime: 0,
    refetchInterval: 15000,
    refetchOnWindowFocus: 'always',
  })
  const [id, choose] = useState<string>()
  const [creating, make] = useState(false)
  const items = list.data ?? []
  const suggested = seed
    ? items.find(
        (s) => s.revision_id === seed.revision_id && s.kind === 'review',
      )
    : (items.find((s) => s.revision_id === props.current?.id) ?? items[0])
  const active = creating ? undefined : (id ?? suggested?.id)
  // Pin the initial pass. A collaborator creating a new pass must not move our playhead or discard our note.
  if (active && !id) choose(active)
  const onOpen = (r: Screening) => {
    const row = items.find((s) => s.id === r.id)
    if (!row) cache.setQueryData(key, [{ ...r, open: 0 }, ...items])
    choose(r.id)
    make(false)
    void list.refetch()
  }
  const back = () => {
    if (items.length) {
      choose(id ?? items[0].id)
      make(false)
    } else props.leave()
  }
  return (
    <ScreeningShell>
      <style>{styles}</style>
      {active ? (
        <Active
          key={active}
          id={active}
          ctx={{ ...props, items, choose, start: () => make(true) }}
        />
      ) : (
        <>
          <header className="rv-head">
            <Tool
              label={tx(items.length ? 'rvReturn' : 'rvExit')}
              onClick={back}
            >
              <ArrowLeft />
            </Tool>
            <strong className="rv-row">
              <MessageSquarePlus />
              {tx('rvScreenDesk')}
            </strong>
            <span className="rv-head-actions">
              <small>{props.branch}</small>
            </span>
          </header>
          {list.error ? (
            <Problem reason={list.error}>
              <Button size="sm" onClick={() => void list.refetch()}>
                {tx('rvRetry')}
              </Button>
            </Problem>
          ) : !list.data ? (
            <output className="rv-loading">{tx('rvWaiting')}</output>
          ) : save ? (
            <NewScreening
              scope={scope}
              items={items}
              seed={creating ? undefined : seed}
              save={save}
              open={onOpen}
            />
          ) : (
            <div className="rv-vacant">
              <Film />
              <strong>{tx('rvEmpty')}</strong>
            </div>
          )}
        </>
      )}
    </ScreeningShell>
  )
}
export function ProjectScreenings({
  leave,
  save,
}: {
  leave: () => void
  save: () => void
}) {
  const { data, store, owner, pid, audio, library, sharedBranch } = useSession()
  const review = useDesk((s) => s.reviewing)
  const dirty = useDesk(isDirty)
  const base = data.revision
  const bid = base.branch_id
  const [mark] = useState(
    () => (value: boolean) => store.setState({ reviewDraft: value }),
  )
  useEffect(() => {
    audio.claim()
  }, [audio])
  const edit = (screen: Screening, n: number) => {
    const state = store.getState()
    if (state.base.id !== screen.revision_id || isDirty(state)) return
    state.inspect(null)
    state.setView(screen.kind === 'board' ? 'board' : 'cut')
    if (screen.kind === 'review')
      state.move(n, indexCut(state.doc, library).at(n)?.clip.id ?? '')
    leave()
  }
  return (
    <ScreeningDesk
      scope={{ owner, pid, bid }}
      branch={data.branches.find((b) => b.id === bid)?.title ?? ''}
      project={data.project.title}
      head={base.number}
      current={base}
      leave={leave}
      save={sharedBranch ? undefined : save}
      seed={review?.seed}
      edit={dirty ? undefined : edit}
      dirty={mark}
    />
  )
}
