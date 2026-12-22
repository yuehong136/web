import { useState, useMemo, useEffect, useRef } from 'react'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import { getCurrentLanguage } from '@/locales/i18n'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { creative, newId } from '@/api/creative'
import type { Comparison } from '@/api/creative-comparison'
import { director, type Command } from '@/api/creative-director'
import {
  working,
  type ProjectBrief,
  type Assembly,
  type MissionScope,
  type Decision,
} from '@/api/creative-missions'
import { shoots, shooting, type Consent } from '@/api/creative-shoots'
import type { Cut } from '@/api/creative-document'
import { continuity, type Correction } from '@/api/creative-continuity'
import { empty, log, base, useMissionHistory, type View } from './director-view'
import { useSession } from './session'
import { subjects } from './direction'
import { isDirty } from './desk'
import { skillKeys } from './use-skills'
import {
  allowed,
  decorate,
  decisionsFor,
  grant,
  initialScope,
  picked,
  contextRows,
  type Choices,
  type Decisions,
} from './director-model'

export function useDirector(initialMission?: string) {
  const session = useSession()
  const { pid, owner, data, caps, library, assets, store } = session
  const revision = data.revision
  const language = getCurrentLanguage().startsWith('zh') ? 'zh' : 'en'
  const cache = useQueryClient()
  const initialRows = useMemo(
    () => decorate(revision, subjects(revision, caps, library)),
    [revision, caps, library],
  )
  function initial(): View {
    const s = store.getState()
    const cursor = s.view === 'board' ? s.layer : s.focus
    const scope = initialScope(initialRows, revision, cursor, language)
    const focus = initialRows.some((r) => r.id === cursor)
      ? cursor
      : (scope.targets[0] ?? initialRows[0]?.id ?? '')
    return {
      ...empty,
      scope,
      focus,
      selectionRequest: 0,
      goal: '',
      model: undefined,
      id: null,
      grid: false,
      compare: 'after',
      reveal: false,
    }
  }
  const [ui] = useState(() =>
    createStore<View>()(() => ({ ...initial(), id: initialMission ?? null })),
  )
  const state = useStore(ui)
  const patch = ui.setState
  const id = state.id
  const query = useQuery({
    enabled: !!id,
    queryKey: [...base(owner, pid), 'detail', revision.branch_id, id],
    queryFn: ({ signal }) =>
      director.detail(pid, id!, signal, revision.branch_id),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: 'always',
    refetchInterval: (q) => {
      const data = q.state.data
      if (!data) return false
      if (working(data.mission) || data.shoots.some(shooting)) return 1200
      return data.mission.state === 'paused' ? 10000 : false
    },
  })
  const detail = query.data
  const mission = detail?.mission
  const stale = !!mission && mission.revision_id !== revision.id
  const original = useQuery({
    enabled: stale,
    queryKey: [
      'creative',
      owner,
      'mission-revision',
      pid,
      mission?.revision_id,
    ],
    queryFn: ({ signal }) =>
      creative.revision(pid, mission!.revision_id, signal),
    staleTime: Infinity,
    retry: false,
    gcTime: 0,
  })
  const source = stale ? original.data : revision
  const rows = useMemo(
    () =>
      !source
        ? []
        : source === revision
          ? initialRows
          : decorate(source, subjects(source, caps, library)),
    [initialRows, source, revision, caps, library],
  )
  const history = useMissionHistory()
  const latest = history.data?.pages[0]?.items[0]
  const catalog = useQuery({
    queryKey: ['creative', owner, 'director-models'],
    queryFn: ({ signal }) => director.models(signal),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: 'always',
  })
  const models = catalog.data ?? []
  const planners = allowed(models, 'ideas')
  const model =
    state.model === undefined ? (planners[0]?.id ?? null) : state.model
  // Only corrected placements belong to the return strip. The report keeps
  // the full review scope for evidence and comparison.
  const scope = useMemo(
    () =>
      state.review?.kind === 'plan'
        ? state.review.brief.scope
        : mission?.kind === 'batch' && mission.scope.inspect_id
          ? { ...mission.scope, targets: mission.steps.map((s) => s.target_id) }
          : (mission?.scope ?? state.scope),
    [state.review, mission, state.scope],
  )
  const brief: ProjectBrief = {
    model_id: model,
    goal: model ? state.goal.trim() : '',
    scope: model
      ? state.scope
      : {
          ...state.scope,
          fields: [],
          image_id: null,
          video_id: null,
          previous_id: null,
        },
  }
  const selected = useMemo(() => contextRows(rows, scope), [rows, scope])
  const shown = mission || state.review ? selected : rows
  const focused =
    shown.find((r) => r.id === state.focus) ??
    shown.find((r) => scope.targets.includes(r.id)) ??
    shown[0]
  const steps =
    mission?.kind === 'plan'
      ? decisionsFor(mission, state.edits)
      : (mission?.draft?.steps ?? [])
  const picks = detail ? picked(detail, state.choices) : []
  const refresh = () => cache.invalidateQueries({ queryKey: base(owner, pid) })
  const refreshOutputs = () => {
    void cache.invalidateQueries({
      queryKey: ['creative', owner, 'shoots', pid],
    })
    void cache.invalidateQueries({ queryKey: skillKeys.shelf(owner) })
  }
  useEffect(() => {
    if (!detail) return
    const added = detail.assets.filter((a) => !library.has(a.id))
    if (added.length) assets(added)
  }, [detail, assets, library])
  const status = mission?.state
  const kind = mission?.kind
  const settled = detail?.shoots.map((s) => s.state).join()
  useEffect(() => {
    if (!id || !status) return
    void cache.invalidateQueries({
      queryKey: log(owner, pid, revision.branch_id),
    })
    if (kind === 'batch') {
      void cache.invalidateQueries({
        queryKey: ['creative', owner, 'shoots', pid],
      })
      void cache.invalidateQueries({ queryKey: skillKeys.shelf(owner) })
    }
  }, [cache, id, status, kind, settled, owner, pid, revision.branch_id])

  const latch = useRef(false)
  // Critiquing a draft does not discard the editor’s candidate selection.
  const inspected = useRef<{
    id: string
    choices: Choices
    focus: string
  } | null>(null)
  const write = useMutation({
    mutationKey: [...base(owner, pid), 'action'],
    meta: { errorFeedback: MutationErrorFeedback.Local },
    retry: false,
    networkMode: 'always',
    gcTime: 0,
    mutationFn: async (action: () => Promise<void>) => action(),
    onSettled: () => {
      latch.current = false
    },
    onError: () => void refresh(),
  })
  function once(action: () => Promise<void>) {
    if (latch.current) return
    latch.current = true
    write.mutate(action)
  }
  function reveal(
    target: string,
    focus = '',
    edits: Decisions = {},
    choices: Choices = {},
  ) {
    patch({
      ...empty,
      id: target,
      goal: '',
      focus,
      edits,
      choices,
      grid: false,
      compare: 'after',
      reveal: false,
    })
    void refresh()
  }
  function show(target: string) {
    if (latch.current) return
    write.reset()
    if (target === id) patch({ history: false })
    else if (state.back?.id === target) {
      patch({
        ...empty,
        ...state.back,
        goal: '',
        compare: 'after',
        grid: false,
        reveal: false,
      })
      void refresh()
    } else if (inspected.current?.id === target) {
      reveal(target, inspected.current.focus, {}, inspected.current.choices)
    } else reveal(target)
  }
  function compose() {
    if (latch.current) return
    write.reset()
    inspected.current = null
    patch(initial(), true)
  }
  function changeScope(change: Partial<MissionScope>) {
    patch((s) => ({ scope: { ...s.scope, ...change, previous_id: null } }))
  }
  function follow(link: boolean) {
    if (!mission || stale || latch.current) return
    write.reset()
    patch({
      ...empty,
      id: null,
      scope: { ...mission.scope, previous_id: link ? mission.id : null },
      model: mission.model?.id ?? null,
      goal: '',
      focus: focused?.id ?? '',
      back: {
        id: mission.id,
        focus: focused?.id ?? '',
        edits: state.edits,
        parked: state.parked,
        captions: state.captions,
      },
      reveal: false,
    })
  }
  function locate(target: string) {
    patch((s) => ({
      grid: false,
      focus: target,
      selectionRequest: s.selectionRequest + 1,
    }))
  }
  function ask(brief: ProjectBrief) {
    once(async () => {
      const offer = await director.quote(pid, brief, revision.document)
      if (brief.model_id) {
        patch({
          review: { kind: 'plan', offer, brief, request: newId() },
          grid: false,
        })
      } else {
        const auth = grant(offer, {
          accept_metered: false,
          accept_unknown: false,
          acknowledge_previous: false,
        })
        const result = await director.plan(
          pid,
          brief,
          offer.expires,
          auth,
          newId(),
        )
        reveal(result.id, focused?.id)
      }
    })
  }
  function decide(target: string, value: Decision | null | undefined) {
    if (mission?.kind !== 'plan' || !mission.proposal || latch.current || stale)
      return
    const previous = steps.find((v) => v.target_id === target)
    patch((s) => {
      const edits = { ...s.edits },
        parked = { ...s.parked }
      if (value === undefined) delete edits[target]
      else edits[target] = value
      if (value === null && previous) parked[target] = previous
      else delete parked[target]
      const reset =
        value === undefined || (!!value && value !== s.parked[target])
      return {
        edits,
        parked,
        focus: target,
        captions: reset ? { ...s.captions, [target]: 0 } : s.captions,
        compare: 'after',
        grid: false,
      }
    })
  }
  function preview() {
    if (!mission || stale || mission.kind !== 'plan') return
    once(async () => {
      const offer = await director.preflight(pid, mission, steps, newId())
      patch({
        review: {
          kind: 'batch',
          offer,
          steps,
          plan: mission,
          request: newId(),
        },
        grid: false,
      })
    })
  }
  function submit(c: Consent) {
    const r = state.review
    if (!r || stale) return
    once(async () => {
      const auth = grant(r.offer, c)
      const result =
        r.kind === 'plan'
          ? await director.plan(pid, r.brief, r.offer.expires, auth, r.request)
          : r.kind === 'batch'
            ? await director.batch(
                pid,
                r.plan,
                r.steps,
                r.offer.entries.map((e) => e.offer.id),
                auth,
                r.request,
                r.offer.expires,
              )
            : await director.control(
                pid,
                r.mission,
                { action: 'resume', epoch: r.mission.epoch, consent: auth },
                r.request,
              )
      if (r.kind === 'resume') {
        patch({ review: null })
        await refresh()
      } else {
        // Keep the title variant previewed during planning, without opting it into the final assembly.
        const choices: Choices = {}
        if (r.kind === 'batch') {
          for (const s of result.steps) {
            const variant = state.captions[s.target_id]
            if (variant !== undefined)
              choices[s.shoot_id] = { variant, include: false }
          }
        }
        if (r.kind === 'plan' && r.brief.scope.inspect_id) {
          inspected.current = {
            id: r.brief.scope.inspect_id,
            choices: state.choices,
            focus: state.focus,
          }
        }
        reveal(result.id, focused?.id, {}, choices)
      }
      if (r.kind !== 'plan') refreshOutputs()
    })
  }
  function control(action: Command['action']) {
    if (!mission) return
    if (action === 'resume') {
      if (!mission.remaining || stale) return
      patch({
        review: {
          kind: 'resume',
          mission,
          offer: mission.remaining,
          request: newId(),
        },
      })
      return
    }
    once(async () => {
      await director.control(
        pid,
        mission,
        { action, epoch: mission.epoch },
        newId(),
      )
      await refresh()
    })
  }
  function collect(sid: string) {
    once(async () => {
      await shoots.change(pid, sid, 'collect')
      refreshOutputs()
      await refresh()
    })
  }
  function redo() {
    if (!mission?.parent_id || !mission.draft || stale) return
    const edits: Decisions = Object.fromEntries(
      mission.scope.targets.map((k) => [k, null]),
    )
    for (const step of mission.draft.steps) {
      const row = mission.steps.find((s) => s.target_id === step.target_id)
      if (
        row &&
        ['failed', 'skipped', 'stopped', 'pending'].includes(row.state)
      )
        edits[step.target_id] = step
    }
    reveal(mission.parent_id, '', edits)
  }
  function audition() {
    if (!mission || stale || !picks.length) return
    once(async () => tryEdit(await director.assemble(pid, mission, picks)))
  }
  function comparePreview(view: Comparison, targets: string[], focus: string) {
    if (
      !mission ||
      stale ||
      view.mission_id !== mission.id ||
      view.branch_id !== revision.branch_id
    )
      return
    const chosen = view.after
      .filter((r) => targets.includes(r.target_id))
      .map(({ shoot_id, variant }) => ({ shoot_id, variant }))
    if (!chosen.length) return
    const keep = view.retainable.filter((id) => targets.includes(id))
    once(async () => {
      const edit = await director.assemble(pid, mission, chosen, {
        comparison: view.proof,
        keep,
      })
      const extra = view.assets.filter((a) => !library.has(a.id))
      if (extra.length) assets(extra)
      tryEdit(edit, targets.includes(focus) ? focus : undefined)
    })
  }
  function previewLook(doc: Cut, target: string) {
    once(async () => {
      const edit = { document: doc, label: 'Studio' }
      const reply = await creative.preview(
        pid,
        revision.branch_id,
        revision.id,
        edit,
      )
      tryEdit({ ...reply, document: doc }, target)
    })
  }
  function tryEdit(value: Assembly, target?: string) {
    const editor = store.getState()
    if (
      isDirty(editor) ||
      editor.base.id !== value.base ||
      !editor.orchestrating
    )
      return
    const changed = new Set(value.impact.placements.map((p) => p.id))
    const first =
      rows.find((r) => r.id === target) ??
      rows.find((r) => !!r.clip && changed.has(r.id)) ??
      rows.find((r) => changed.has(r.id))
    const clip = target
      ? revision.document.clips.find((c) => c.id === target)
      : undefined
    if (!first && !clip) {
      store.setState({ failure: 'daNothing' })
      return
    }
    if (
      !editor.audition('revision', () => ({
        document: value.document,
        focus: target ?? first?.id,
        frame: first?.start ?? 0,
      }))
    )
      return
    store.setState({ view: first?.clip || clip ? 'cut' : 'board' })
  }
  function dismiss() {
    write.reset()
    store.setState({ failure: null })
  }
  function cancel() {
    if (latch.current) return
    dismiss()
    patch({ review: null })
  }
  return {
    state,
    scope,
    model,
    brief,
    patch,
    models,
    planners,
    catalog,
    rows,
    shown,
    selected,
    focused,
    steps,
    picks,
    history,
    latest,
    source,
    stale,
    mission,
    detail,
    query,
    write,
    original,
    show,
    compose,
    follow,
    changeScope,
    locate,
    decide,
    inspect: () => ask(brief),
    ask,
    previewLook,
    correct: (cmd: Correction) =>
      once(async () =>
        tryEdit(
          await continuity.preview(pid, revision.document, cmd),
          cmd.targets[0],
        ),
      ),
    preview,
    submit,
    control,
    collect,
    redo,
    audition,
    comparePreview,
    dismiss,
    cancel,
  }
}
export type Director = ReturnType<typeof useDirector>
