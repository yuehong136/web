import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Asset } from '@/api/creative-document'
import type { Receipt } from '@/api/creative-jobs'
import { stageAPI } from '@/api/creative-stage'
import {
  type Channel,
  type Joint,
  type PerformanceTake,
} from '@/api/creative-performance'
import { useDesk, useSession, useTimeline } from '@/pages/creative/session'
import { initialBrief, type Brief } from '@/pages/creative/stage/direction'
import { stageOverlayOpen } from '@/pages/creative/stage/shortcuts'
import { useStageLayout } from '@/pages/creative/stage/use-stage-layout'
import type { FrameScan } from '@/pages/creative/stage/composition'
import { useSceneVersion } from '@/pages/creative/use-scene-version'
import {
  priorPerformances,
  savedPerformance,
} from '@/pages/creative/stage/reference'
import { useClock } from '@/pages/creative/transport'
import { isDirty } from '@/pages/creative/desk'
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
import { optics, groupOf } from '@/pages/creative/stage/axes'
import { togglePoint, writePose, inside } from '@/pages/creative/stage/pickup'
import type { Overlay, Eye } from '@/pages/creative/stage/viewport'

export type Page =
  'pgAgent' | 'pgAct' | 'pgRig' | 'pgWardrobe' | 'pgCamera' | 'pgWork'
export type Decision = {
  id: string
  job: Receipt
  basis: PerformanceTake
  draft: PerformanceTake
}
export type Commands = { save: () => void; back: () => void; board: () => void }
export const articulation: Record<Joint, Channel> = {
  LeftHand: 'wristL',
  LeftForeArm: 'bendL',
  LeftArm: 'liftL',
  LeftShoulder: 'clavicleL',
  LeftUpLeg: 'strideL',
  LeftLeg: 'kneeL',
  LeftFoot: 'heelL',
  RightHand: 'wristR',
  RightForeArm: 'bendR',
  RightArm: 'liftR',
  RightShoulder: 'clavicleR',
  RightUpLeg: 'strideR',
  RightLeg: 'kneeR',
  RightFoot: 'heelR',
  Hips: 'turn',
  Spine2: 'twist',
  Neck: 'nod',
  Head: 'look',
  Pony: 'pony',
  Scarf: 'silk',
}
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
  const active =
    offer?.id === id &&
    offer.basis === current &&
    offer.job.revision_id === data.revision.id
      ? offer
      : null
  const take = active?.draft ?? current
  const aligned =
    inspection?.clip === id && inspection.offer === active?.job.id && !rest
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
  const reference = useMemo(() => {
    if (!aligned) return
    if (aligned.saved)
      return version
        ? savedPerformance(version, revision, clip, library, take)
        : undefined
    return active ? current : underlying(current, aligned.span)
  }, [aligned, version, revision, clip, library, take, active, current])
  function compareVersion(target: string) {
    pause()
    if (!target) {
      inspectPair(
        aligned && (aligned.span || active)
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
      offer: active?.job.id,
      full: aligned?.full ?? true,
      saved: { base: data.revision.id, id: target },
    })
  }
  const compare = !!reference
  const detail = reference && inspection?.detail
  const canCompare = !rest && (compare || !!active || !!current.pickups?.length)
  const full = compare && eye === 'shot' && !!inspection?.full
  function pair(mode: boolean | 'detail' | 'wipe' | 'full') {
    if (!mode) {
      inspectPair(null)
      return
    }
    const stored = !active
      ? pickupAt(
          current,
          frame,
          (compare && inspection?.span) || selected,
          lane,
        )
      : undefined
    if (!active && !stored && !version) return
    const tracks = active?.job.motion?.patch?.tracks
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
      offer: active?.job.id,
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
  const editable = !locked && !active && (!version || compare)
  const selected =
    region?.id === id && region.end <= frames
      ? { start: region.start, end: region.end }
      : null
  const catalog = useQuery({
    queryKey: ['creative', owner, pid, 'performance'],
    queryFn: ({ signal }) => stageAPI.catalog(pid, signal),
    enabled: !!caps.blender,
    retry: false,
    staleTime: 30000,
    gcTime: 0,
  })
  const config = catalog.data?.available ? catalog.data : undefined
  const source = config?.cast.find((c) => c.rig === take.rig)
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
      show(null)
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
    if (loop) {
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
      show(null)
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
    setPage(page === 'pgRig' ? 'pgRig' : 'pgAct')
    inspect(true)
  }
  function visit(next: Page) {
    if (next === 'pgRig') pair(false)
    layout.setEditor(false)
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
  function preview(candidate: Decision | null) {
    pause()
    show(candidate)
    pair(false)
    bind(false)
    guide('none')
    view('shot')
    if (candidate) {
      const w = candidate.job.motion?.patch?.window
      seek(
        w ? Math.floor((w.start + w.end - 1) / 2) : Math.floor(frames * 0.78),
      )
      if (w) mark({ id, ...w })
    }
  }
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || e.isComposing || e.altKey || stageOverlayOpen())
      return
    const el = e.target
    if (
      !(el instanceof HTMLElement) ||
      el.closest(
        'input,textarea,select,[contenteditable=true],[role=slider],[role=combobox]',
      )
    )
      return
    const command = e.metaKey || e.ctrlKey
    const key = e.key.toLowerCase()
    if (command && key === 's') {
      e.preventDefault()
      if (isDirty(store.getState())) save()
    } else if (command && key === 'z') {
      e.preventDefault()
      preview(null)
      store.getState().undo(e.shiftKey)
    } else if (!command) {
      if (key === ' ' && !el.closest('button,a,[role=button]')) {
        e.preventDefault()
        if (!e.repeat) play()
      } else if (key === 'arrowleft' || key === 'arrowright') {
        e.preventDefault()
        seek(frame + (key === 'arrowright' ? 1 : -1) * (e.shiftKey ? 10 : 1))
      } else if (key === 'k' && !e.repeat) toggleKey(lane)
      else if (key === 'f' && !e.repeat) expand(!immersive)
      else if (key === 'escape') {
        if (immersive) expand(false)
        else if (layout.editor && panel) layout.closeEditor()
        else if (compare || version) pair(false)
        else if (active) preview(null)
        else list(false)
      }
    }
  })
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKey(e)
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])
  return {
    layout,
    page,
    scan,
    reportScan,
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
