import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import {
  type EditDraft,
  type EditState,
  type EditTask,
  type EditItem,
  type EditDecision,
  type EditConsent,
  MAX_EDITS,
  editMethod,
} from '@/api/image-edits'
import type { VersionInfo } from '@/api/image-artworks'
import { useEditRequests, inProgress } from '@/hooks/use-edit-request'
import { useVersionRender } from '@/hooks/use-artwork-request'
import { createSubmissionIds } from '@/lib/submission-ids'
import type { ImageModel } from '@/pages/images/draft'
import {
  blankTask,
  editable,
  needsNote,
  remainingPoints,
} from '@/pages/images/edit-geometry'
import {
  onlineListener,
  isDraftConflict,
} from '@/pages/images/use-studio-draft'
import type { Studio } from '@/pages/images/use-version-studio'

export type EditProps = {
  studio: Studio
  entry: NonNullable<Studio['edits']>
  models: ImageModel[]
  preferred?: string
}
export type EditScope = EditProps & {
  initial?: string
  fork: boolean
  change: (key?: string | null) => void
}
type Buffer = { origin?: EditDraft; state: EditState }
export function useEditSession({
  studio: s,
  entry,
  models,
  preferred,
  initial,
  fork,
  change,
}: EditScope) {
  const { base } = entry
  const work = s.work.id
  const [id, setId] = useState(initial)
  const { current, save, remove, plan, run, decide } = useEditRequests(
    work,
    base,
    id,
  )
  const render = useVersionRender(work)
  const row = current.data
  const online = useSyncExternalStore(
    onlineListener,
    () => navigator.onLine !== false,
  )
  const [ids] = useState(() => createSubmissionIds<unknown>())
  const [buffer, setBuffer] = useState<Buffer>()
  const [composing, compose] = useState(false)
  const [seed] = useState<EditState>(() => ({
    model_id:
      (
        models.find((m) => m.id === preferred) ??
        models.find((m) => m.image_generation.edit_modes?.includes('markup')) ??
        models[0]
      )?.id ?? null,
    tasks: [blankTask(base)],
  }))
  const state = buffer?.state ?? row?.state ?? seed
  const [files, setFiles] = useState<Record<string, string>>({})
  function file(version: string) {
    return (
      row?.files[version] ??
      files[version] ??
      (base === version ? entry.file : undefined) ??
      s.timeline.items.find((item) => item.id === version)?.file_id ??
      undefined
    )
  }
  const [focus, setFocus] = useState(
    initial === entry.edit_id ? entry.task_id : undefined,
  )
  const tasks = state.tasks
  const active = tasks.find((t) => t.id === focus) ?? tasks[0]
  const status = (t: EditTask) => row?.items.find((i) => i.task_id === t.id)
  const item = status(active)
  const model = models.find((m) => m.id === state.model_id)
  const [picked, choose] = useState<Record<string, boolean>>({})
  const selected = tasks.filter(
    (t) =>
      editable(status(t)) &&
      (picked[t.id] ?? (!status(t) && !row?.items.length)),
  )
  const ready = tasks.flatMap((t) => {
    const slot = status(t)
    return slot?.state === 'ready' && !slot.stale && picked[slot.id]
      ? [slot]
      : []
  })
  const pending = !!buffer || save.isPending
  const busy =
    remove.isPending ||
    run.isPending ||
    decide.isPending ||
    plan.isPending ||
    render.isPending
  const blocked = busy || !!plan.data || composing
  const activity = row?.items.some(inProgress) ?? false
  const conflict =
    isDraftConflict(save.error) ||
    !!(buffer?.origin && row && buffer.origin.revision !== row.revision)
  const synced = !!row && !pending && !conflict && online && !current.error
  const locked = useRef(false)
  const saving = useRef(false)
  const { setTextChanged } = s.leave
  useEffect(() => {
    setTextChanged(pending || busy)
    return () => setTextChanged(false)
  }, [pending, busy, setTextChanged])

  const { mutateAsync: persist } = save
  const sync = useCallback(
    async (copy = false) => {
      if (
        saving.current ||
        locked.current ||
        !online ||
        (!buffer && !copy) ||
        composing ||
        (!copy && conflict)
      )
        return
      saving.current = true
      const origin = copy ? undefined : buffer?.origin
      const forked = copy || fork
      const identity = [work, base, forked, state]
      try {
        const result = await persist(
          origin
            ? { origin, content: state }
            : {
                request_id: ids.request(identity),
                content: state,
                fork: forked,
              },
        )
        ids.confirm(identity)
        setId(result.id)
        // Preserve newer strokes and composition text while the earlier save
        // was pending. Never rebase a local change onto another tab's revision.
        setBuffer((next) =>
          next && next.state !== state
            ? { ...next, origin: result }
            : undefined,
        )
        if (copy) choose({})
      } catch {
        // Keep the unsaved buffer and stable key. The user can retry or fork.
      } finally {
        saving.current = false
      }
    },
    [
      base,
      buffer,
      composing,
      conflict,
      fork,
      ids,
      online,
      persist,
      state,
      work,
    ],
  )
  useEffect(() => {
    if (
      !buffer ||
      !online ||
      save.isPending ||
      save.error ||
      conflict ||
      composing ||
      busy
    )
      return
    const handle = window.setTimeout(() => void sync(), 450)
    return () => window.clearTimeout(handle)
  }, [
    buffer,
    online,
    save.isPending,
    save.error,
    conflict,
    composing,
    busy,
    sync,
  ])
  const update = (next: EditState) => {
    if (remainingPoints(next.tasks) < 0) return
    if (save.error && !conflict) save.reset()
    if (plan.error) plan.reset()
    if (decide.error) decide.reset()
    if (run.error) run.reset()
    setBuffer((prev) => ({ state: next, origin: prev?.origin ?? row }))
  }
  const patch = (task: EditTask) => {
    if (
      (blocked && !composing) ||
      task.id !== active.id ||
      item?.state === 'accepted'
    )
      return
    update({ ...state, tasks: tasks.map((t) => (t.id === task.id ? task : t)) })
  }
  function select(task: EditTask) {
    if (!blocked) setFocus(task.id)
  }
  function append(version: string, template?: EditTask) {
    const next = blankTask(version)
    if (template) {
      next.mode = template.mode
      next.feather_px = template.feather_px
      next.prompt = template.prompt
      next.marks = template.marks
    }
    update({ ...state, tasks: [...tasks, next] })
    choose((old) => ({ ...old, [next.id]: true }))
    setFocus(next.id)
  }
  const add = async (versions: VersionInfo[], copy = false) => {
    if (
      blocked ||
      locked.current ||
      !versions.length ||
      tasks.length + versions.length > MAX_EDITS
    )
      return false
    locked.current = true
    render.reset()
    try {
      const additions = versions.map((version) => {
        const fresh = blankTask(version.id)
        return copy
          ? { ...active, id: fresh.id, version_id: version.id }
          : fresh
      })
      const next = [...tasks, ...additions]
      if (remainingPoints(next) < 0) return false
      const sources: Record<string, string> = {}
      for (const version of versions) {
        sources[version.id] =
          file(version.id) ??
          version.file_id ??
          (await render.mutateAsync({ id: version.id, purpose: 'export' }))
      }
      setFiles((old) => ({ ...old, ...sources }))
      update({ ...state, tasks: next })
      choose((old) => ({
        ...old,
        ...Object.fromEntries(additions.map((t) => [t.id, true])),
      }))
      setFocus(additions[0].id)
      return true
    } catch {
      // The failed export is visible in the session. Never send a thumbnail.
      return false
    } finally {
      locked.current = false
    }
  }
  const duplicate = () => {
    if (blocked || tasks.length >= MAX_EDITS || !canCopy) return
    append(active.version_id, active)
  }
  const canCopy =
    remainingPoints(tasks) >=
    active.marks.reduce((n, m) => n + m.points.length, 0)
  const drop = () => {
    if (
      blocked ||
      tasks.length === 1 ||
      (!editable(item) && item?.state !== 'accepted')
    )
      return
    const remaining = tasks.filter((t) => t !== active)
    setFocus(remaining[0].id)
    update({ ...state, tasks: remaining })
  }
  const issue = (rows: EditTask[]) => {
    if (!model) return 'noModel'
    if (!rows.length) return 'pick'
    if (
      rows.some(
        (t) => !model.image_generation.edit_modes?.includes(editMethod(t)),
      )
    )
      return 'unsupported'
    return rows.map(needsNote).find(Boolean)
  }
  const canReview = synced && !activity && !blocked
  const review = async (rows: EditTask[]) => {
    if (
      !canReview ||
      locked.current ||
      !row ||
      issue(rows) ||
      rows.some((t) => !editable(status(t)))
    )
      return
    locked.current = true
    run.reset()
    decide.reset()
    try {
      await plan.mutateAsync([row, rows.map((t) => t.id)])
    } catch {
      void current.refetch()
    } finally {
      locked.current = false
    }
  }
  const offer = plan.data
  const valid = !!(
    offer &&
    synced &&
    row &&
    offer.revision === row.revision &&
    plan.variables?.[0].id === row.id &&
    offer.items.every((e) => {
      const now = row.items.find((i) => i.task_id === e.task_id)
      return (
        editable(now) &&
        now?.id ===
          plan.variables?.[0].items.find((i) => i.task_id === e.task_id)?.id
      )
    })
  )
  const approve = async (consent: EditConsent) => {
    if (
      !row ||
      !offer ||
      !valid ||
      busy ||
      locked.current ||
      Date.parse(offer.expires_at) <= Date.now()
    )
      return
    locked.current = true
    const identity = [row.id, offer.plan_id, consent]
    try {
      await run.mutateAsync([row, offer, consent, ids.request(identity)])
      ids.confirm(identity)
      setFocus(offer.items[0].task_id)
      choose((old) => ({
        ...old,
        ...Object.fromEntries(offer.items.map((i) => [i.task_id, false])),
      }))
      plan.reset()
    } catch {
      // onSettled reconciles first. No implicit resubmission.
    } finally {
      locked.current = false
    }
  }
  const act = async (
    action: EditDecision,
    rows: EditItem[],
    original = false,
  ) => {
    if (
      !synced ||
      blocked ||
      !row ||
      !rows.length ||
      locked.current ||
      rows.some(
        (i) =>
          !row.items.some(
            (live) =>
              live.id === i.id &&
              live.state === i.state &&
              live.stale === i.stale,
          ),
      )
    )
      return
    locked.current = true
    plan.reset()
    run.reset()
    const keys = rows.map((i) => i.id)
    const identity = [id, row.revision, action, keys, original]
    try {
      await decide.mutateAsync([
        row,
        action,
        keys,
        original,
        ids.request(identity),
      ])
      ids.confirm(identity)
      choose((old) => ({
        ...old,
        ...Object.fromEntries(rows.map((i) => [i.task_id, false])),
      }))
    } catch {
      // Decision results are also reconciled when the network is interrupted.
    } finally {
      locked.current = false
    }
  }
  return {
    s,
    work,
    base,
    id,
    row,
    current,
    online,
    pending,
    conflict,
    synced,
    save,
    remove,
    sync,
    change,
    compose,
    state,
    active,
    model,
    models,
    tasks,
    selected,
    ready,
    item,
    status,
    file,
    activity,
    blocked,
    busy,
    issue,
    select,
    add,
    duplicate,
    canCopy,
    drop,
    patch,
    picked,
    choose,
    selectModel: (model_id: string) => update({ ...state, model_id }),
    offer,
    plan,
    run,
    decide,
    approve,
    review,
    canReview,
    valid,
    act,
    render,
    number: (version: string) =>
      s.timeline.items.find((v) => v.id === version)?.number,
  }
}
export type Session = ReturnType<typeof useEditSession>
