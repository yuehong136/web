import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Asset } from '@/api/creative-document'
import type { Receipt } from '@/api/creative-jobs'
import { stageAPI, type FitResult } from '@/api/creative-stage'
import {
  type Channel,
  type Joint,
  type MotionWindow,
  type PerformanceTake,
} from '@/api/creative-performance'
import { useDesk, useSession, useTimeline } from '@/pages/creative/session'
import { initialBrief, type Brief } from '@/pages/creative/stage/direction'
import { useContactView } from '@/pages/creative/stage/contact-view'
import { useStageLayout } from '@/pages/creative/stage/use-stage-layout'
import {
  layoutOf,
  startDuo,
  useDuo,
  visible,
  type Duo,
  type Look,
} from '@/pages/creative/stage/use-duo'
import { useStageKeys } from '@/pages/creative/stage/use-stage-keys'
import type { FrameScan } from '@/pages/creative/stage/composition'
import type { Fabric } from '@/pages/creative/stage/skin'
import { useSceneVersion } from '@/pages/creative/use-scene-version'
import {
  priorPerformances,
  savedPerformance,
} from '@/pages/creative/stage/reference'
import { useClock } from '@/pages/creative/transport'
import {
  EditError,
  indexCut,
  patchById,
  substitute,
  type Segment,
} from '@/pages/creative/timeline'
import {
  bound,
  emptyTake,
  clipTake,
  keyed,
  type Pose,
} from '@/pages/creative/stage/curves'
import {
  follow,
  comparisonLayout,
  underlying,
  pickupAt,
  type Pair,
} from '@/pages/creative/stage/inspection'
import { articulation, optics, groupOf } from '@/pages/creative/stage/axes'
import { togglePoint, writePose, inside } from '@/pages/creative/stage/pickup'
import type { Overlay, Eye } from '@/pages/creative/stage/viewport'

export type Page =
  | 'pgAgent'
  | 'pgMoves'
  | 'pgAct'
  | 'pgRig'
  | 'pgWardrobe'
  | 'pgCamera'
  | 'pgWork'
type Audition = {
  id: string
  revision: string
  basis: PerformanceTake
  draft: PerformanceTake
  title: string
  fit?: FitResult
  window?: MotionWindow
}
export type Decision = {
  id: string
  job: Receipt
  basis: PerformanceTake
  draft: PerformanceTake
}
export type Commands = { save: () => void; back: () => void; board: () => void }
export function useStage({
  back,
  board,
  save,
  subject,
}: { subject: Segment } & Commands) {
  const { caps, pid, owner, store, data, library, sharedBranch } = useSession()
  const timeline = useTimeline()
  const layout = useStageLayout()
  const transport = useClock(true)
  const [scan, reportScan] = useState<FrameScan>()
  // Read from the loaded figure itself, so practice and registered figures agree.
  const [fabrics, reportFabrics] = useState<{ rig: string; parts: Fabric[] }>()
  const [page, setPage] = useState<Page>(caps.planner ? 'pgAgent' : 'pgAct')
  const [joint, focus] = useState<Joint>('LeftHand')
  const [lane, track] = useState<Channel>('bendL')
  const [eye, view] = useState<Eye>('shot')
  const [guides, guide] = useState<Overlay>('none')
  const [rest, bind] = useState(false)
  const [grid, lines] = useState(false)
  const [loop, repeat] = useState(false)
  const [split, wipe] = useState(50)
  const [inspection, inspectPair] = useState<Pair | null>(null)
  const [immersive, expand] = useState(false)
  const [tryout, listen] = useState<Audition | null>(null)
  const [offer, show] = useState<Decision | null>(null)
  const [deck, choose] = useState<string | null>(null)
  const [panel, inspect] = useState(true)
  const [rail, list] = useState(false)
  const [region, mark] = useState<{
    id: string
    start: number
    end: number
  } | null>(null)
  const [notice, say] = useState<string | null>(null)
  const { clip } = subject
  const { frames, id } = clip
  const anchors = useContactView(id)
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => say(null), 3600)
    return () => window.clearTimeout(timer)
  }, [notice])
  const [drafts, editBrief] = useState<Record<string, Brief>>({})
  const brief = drafts[id] ?? initialBrief
  function revise(patch: Partial<Brief>) {
    editBrief((old) => ({
      ...old,
      [id]: { ...(old[id] ?? initialBrief), ...patch },
    }))
  }
  const frame = bound(useDesk((s) => s.frame) - subject.start, 0, frames - 1)
  const current = useMemo(
    () => clipTake(clip, subject.asset) ?? emptyTake(frames),
    [clip, subject.asset, frames],
  )
  const { duo, open: openDuo, ...shown } = useDuo(id, current, data.revision.id)
  const selected =
    region?.id === id && region.end <= frames
      ? { start: region.start, end: region.end }
      : null
  const active =
    !duo &&
    offer?.id === id &&
    offer.basis === current &&
    offer.job.revision_id === data.revision.id
      ? offer
      : null
  const audition =
    !active &&
    !duo &&
    page === 'pgMoves' &&
    tryout?.id === id &&
    tryout.basis === current &&
    tryout.revision === data.revision.id &&
    // An import made for a range is no answer once that range has moved.
    (!tryout.fit ||
      (tryout.window?.start === selected?.start &&
        tryout.window?.end === selected?.end))
      ? tryout
      : null
  const review = !!active || !!audition || !!duo
  const offerId =
    duo?.group ?? active?.job.id ?? (audition ? 'local' : undefined)
  const take = shown.take ?? active?.draft ?? audition?.draft ?? current
  const aligned =
    inspection?.clip === id && inspection.offer === offerId && !rest
      ? inspection
      : undefined
  const versions = useMemo(
    () => priorPerformances(data, !!sharedBranch),
    [data, sharedBranch],
  )
  const savedId =
    aligned?.saved?.base === data.revision.id ? aligned.saved.id : undefined
  const version = versions.find((r) => r.id === savedId)
  const { revision, past } = useSceneVersion(
    version?.id ?? data.revision.id,
    !!version,
  )
  const catalog = useQuery({
    queryKey: ['creative', owner, pid, 'performance'],
    queryFn: ({ signal }) => stageAPI.catalog(pid, signal),
    enabled: !!caps.blender,
    retry: false,
    staleTime: 30000,
    gcTime: 0,
  })
  const config = catalog.data?.available ? catalog.data : undefined
  const cast = config?.cast
  const against = useMemo(() => {
    if (!aligned) return
    if (aligned.saved)
      return version
        ? savedPerformance(version, revision, clip, library, take, cast)
        : undefined
    return review ? current : underlying(current, aligned.span)
  }, [aligned, version, revision, clip, library, take, cast, review, current])
  const reference = duo ? shown.reference : against
  function compareVersion(target: string) {
    pause()
    if (!target) {
      inspectPair(
        aligned && (aligned.span || review)
          ? { ...aligned, saved: undefined }
          : null,
      )
      return
    }
    if (!versions.some((r) => r.id === target)) return
    if (!aligned) view('shot')
    bind(false)
    guide('none')
    inspectPair({
      ...aligned,
      clip: id,
      offer: offerId,
      full: aligned?.full ?? true,
      saved: { base: data.revision.id, id: target },
    })
  }
  const compare = !!reference
  const detail = reference && aligned?.detail
  const canCompare =
    !rest &&
    (duo
      ? visible(duo, 'both')
      : compare || review || !!current.pickups?.length)
  const full = compare && eye === 'shot' && !!aligned?.full
  function look(view: Look) {
    if (!duo || !visible(duo, view)) return
    if (view === 'both') pair('full')
    else openDuo({ ...duo, view })
  }
  function compareTakes(group: string, takes: Duo['takes']) {
    if (!duo) preview(null)
    const revision = data.revision.id
    const next = startDuo({ id, group, revision, basis: current, takes })
    openDuo(next)
    inspectPair(layoutOf(next, 'full', joint))
  }
  function pair(mode: boolean | 'detail' | 'wipe' | 'full') {
    if (duo) {
      if (!visible(duo, 'both')) return
      const layout = layoutOf(duo, mode, follow([lane], joint))
      openDuo({ ...duo, view: 'both' })
      inspectPair(layout)
      bind(false)
      guide('none')
      if (layout.full) view('shot')
      return
    }
    if (!mode) {
      inspectPair(null)
      return
    }
    const stored = !review
      ? pickupAt(
          current,
          frame,
          (compare && inspection?.span) || selected,
          lane,
        )
      : undefined
    if (!review && !stored && !version) return
    const tracks = active?.job.motion?.patch?.tracks ?? audition?.draft.tracks
    const keys = tracks ? keyed(tracks) : (stored?.keys ?? [])
    bind(false)
    guide('none')
    if (stored && !compare) {
      pause()
      seek(stored.peak)
      track(keys[0])
      mark({ ...stored.span, id })
    }
    const whole = comparisonLayout(keys, mode)
    if (whole) view('shot')
    inspectPair({
      full: whole,
      clip: id,
      offer: offerId,
      span: stored?.span,
      saved: version ? aligned?.saved : undefined,
      detail:
        mode === 'detail'
          ? { joint: follow(keys.length ? keys : [lane], joint), zoom: 1 }
          : undefined,
    })
  }
  function magnify(detail: NonNullable<Pair['detail']>) {
    inspectPair((w) => (w ? { ...w, detail } : null))
  }
  const playing = useDesk((s) => s.playing)
  const committing = useDesk((s) => s.committing)
  const locked = clip.locked || committing
  const editable = !locked && !review && (!version || compare)
  const source = cast?.find((c) => c.rig === take.rig)
  const prior = data.revision.document.clips.find((c) => c.id === id)
  const saved = prior?.frames === frames && !prior.locked
  function pause() {
    store.setState({ playing: false })
  }
  function seek(at: number) {
    store.getState().move(subject.start + bound(at, 0, frames - 1), id)
  }
  function pick(item: Segment) {
    if (subject.clip !== item.clip) {
      openDuo(null)
      show(null)
      listen(null)
      pair(false)
      choose(null)
      mark(null)
      say(null)
    }
    store.getState().move(item.start, item.clip.id)
    list(false)
  }
  function play() {
    bind(false)
    if (loop || review) {
      store.setState({ loop: { start: subject.start, end: subject.end } })
      if (!playing && frame === frames - 1)
        store.setState({ frame: subject.start })
    } else store.setState({ loop: null })
    transport()
  }
  function change(
    fn: (t: PerformanceTake) => PerformanceTake,
    group?: string,
    position?: number,
  ) {
    if (!editable) return false
    return store.getState().edit(
      (doc) => {
        const item = doc.clips.find((v) => v.id === id)
        if (!item || item.locked || item.frames !== frames)
          throw new EditError('performance_changed')
        const take = clipTake(item, subject.asset) ?? current
        const next = fn(take)
        if (next === take) return { document: doc }
        return {
          document: {
            ...doc,
            clips: patchById(doc.clips, id, { performance: next }),
          },
          focus: id,
          frame: subject.start + (position ?? frame),
        }
      },
      group ? id + '_' + group : undefined,
    )
  }
  function apply(next: PerformanceTake, asset?: Asset) {
    if (locked) return false
    const ok = store.getState().edit((doc) => {
      const target = indexCut(doc, library).video.find((x) => x.clip.id === id)
      if (
        !target ||
        target.clip !== clip ||
        target.clip.frames !== next.frames ||
        store.getState().base.id !== data.revision.id
      )
        throw new EditError('performance_changed')
      const cut = asset ? substitute(doc, target, asset).document : doc
      return {
        document: {
          ...cut,
          clips: patchById(cut.clips, id, { performance: next }),
        },
        focus: id,
        frame: subject.start + frame,
      }
    })
    if (ok) {
      openDuo(null)
      show(null)
      listen(null)
      pair(false)
      bind(false)
      say(asset ? 'pgUndoTip' : 'pgDraft')
    }
    return ok
  }
  const armed = editable && inside(selected, frame)
  function toggleKey(key: Channel) {
    if (armed && !take.pins.includes(key))
      change((t) => togglePoint(t, selected, key, frame))
  }
  function pose(
    values: Partial<Pose>,
    group?: string,
    ease?: 'linear' | 'smooth' | 'hold',
  ) {
    if (!armed) return false
    return change((t) => writePose(t, selected, values, frame, ease), group)
  }
  function select(key: Joint) {
    pause()
    focus(key)
    track(articulation[key])
    layout.setEditor(false)
    if (page !== 'pgMoves') setPage(page === 'pgRig' ? 'pgRig' : 'pgAct')
    inspect(true)
  }
  function visit(next: Page) {
    if (next !== 'pgMoves' && tryout) {
      listen(null)
      pair(false)
      pause()
    }
    if (next === 'pgRig') pair(false)
    layout.setEditor(false)
    if (next !== page) say(null)
    setPage(next)
    inspect(true)
    list(false)
    if (next === 'pgRig') {
      guide(guides === 'weight' ? guides : 'skeleton')
    } else {
      bind(false)
      guide(next === 'pgAct' ? 'hands' : 'none')
      if (next === 'pgCamera' && !optics.includes(groupOf(lane)))
        track('distance')
      if (next === 'pgAct' && optics.includes(groupOf(lane)))
        track(articulation[joint])
    }
  }
  function auditionMove(
    title: string,
    draft: PerformanceTake,
    fit?: FitResult,
    within?: MotionWindow,
  ) {
    if (locked || active || draft.frames !== frames) return
    if (selected && !within) return
    preview(null)
    listen({
      id,
      revision: data.revision.id,
      basis: current,
      title,
      draft,
      fit,
      window: within,
    })
    const touch = draft.contacts?.grasp?.touch
    seek(
      within
        ? Math.floor((within.start + within.end - 1) / 2)
        : touch && touch < frames && !draft.contacts?.clock
          ? touch
          : Math.floor(frames * 0.39),
    )
  }
  function preview(candidate: Decision | null) {
    pause()
    listen(null)
    openDuo(null)
    show(candidate)
    inspectPair(null)
    bind(false)
    guide('none')
    view('shot')
    if (candidate) {
      const w = candidate.job.motion?.patch?.window
      seek(
        w
          ? Math.floor((w.start + w.end - 1) / 2)
          : candidate.draft.contacts?.grasp &&
              candidate.draft.contacts.grasp.touch < frames
            ? candidate.draft.contacts.grasp.touch
            : Math.floor(
                frames *
                  (candidate.draft.contacts?.floor?.L.length ? 0.39 : 0.78),
              ),
      )
      if (w) mark({ id, ...w })
    }
  }
  useStageKeys({
    store,
    frame,
    lane,
    paired: !!duo,
    compared: compare || !!version,
    review,
    immersive,
    editor: layout.editor && panel,
    closeEditor: layout.closeEditor,
    save,
    play,
    seek,
    toggleKey,
    look,
    expand,
    pair,
    preview,
    list,
  })
  return {
    layout,
    anchors,
    page,
    scan,
    reportScan,
    fabrics,
    reportFabrics,
    brief,
    revise,
    visit,
    joint,
    select,
    lane,
    track,
    eye,
    view,
    guides,
    guide,
    grid,
    lines,
    rest,
    bind,
    loop,
    repeat,
    split,
    wipe,
    compare,
    reference,
    canCompare,
    versions,
    version,
    compareVersion,
    reading: !!version && past.isPending,
    readError: !!version && past.isError,
    retryReference: past.refetch,
    full,
    detail,
    magnify,
    pair,
    immersive,
    expand,
    active,
    duo,
    look,
    compareTakes,
    audition,
    auditionMove,
    review,
    preview,
    deck,
    choose,
    panel,
    inspect,
    rail,
    list,
    selected,
    mark,
    notice,
    say,
    subject,
    id,
    frame,
    frames,
    current,
    take,
    playing,
    locked,
    editable,
    armed,
    pose,
    catalog,
    config,
    source,
    saved,
    pause,
    seek,
    pick,
    play,
    change,
    apply,
    toggleKey,
    timeline,
    save,
    back,
    board,
  }
}
export type Stage = ReturnType<typeof useStage>
