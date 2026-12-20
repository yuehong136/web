import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import isEqual from 'lodash/isEqual'
import { APIError } from '@/api/client'
import type { LayerOutput } from '@/api/image-artworks'
import type {
  BoardId,
  DraftState,
  LayoutBoard,
  LayoutDraft,
  Decision,
  TemplateField,
} from '@/api/image-layouts'
import { useDraftRequests } from '@/hooks/use-layout-request'
import { createSubmissionIds } from '@/lib/submission-ids'
import { ordered, useLayerHistory } from '@/pages/images/layer-history'

export const boardSizes = {
  square: [1080, 1080],
  wide: [1920, 1080],
  story: [1080, 1920],
} as const
export const boardNames = Object.keys(boardSizes) as BoardId[]
function blank(id: BoardId, follow: boolean): LayoutBoard {
  return {
    id,
    selected: true,
    fit: follow ? 'follow' : 'cover',
    color: '#ffffff',
    focus_x: 0.5,
    focus_y: 0.5,
    title: null,
    positions: [],
  }
}
function canonical(state: DraftState): DraftState {
  // A template's source manifest is an opaque, immutable server snapshot.
  if (state.template) return state
  return { ...state, output: state.output && ordered(state.output) }
}
export function onlineListener(change: () => void) {
  window.addEventListener('online', change)
  window.addEventListener('offline', change)
  return () => {
    window.removeEventListener('online', change)
    window.removeEventListener('offline', change)
  }
}
export function isDraftConflict(error: unknown) {
  return (
    error instanceof APIError && (error.status === 412 || error.status === 428)
  )
}
interface Session {
  scope: string
  epoch: number
  active: boolean
  started: boolean
  newCopy?: boolean
  seed?: LayerOutput
  confirmed?: LayoutDraft
  design: DraftState
  past: DraftState[]
  future: DraftState[]
  typing?: string
  failure?: unknown
}
function fresh(
  scope: string,
  follow: boolean,
  epoch = 0,
  row?: LayoutDraft,
): Session {
  const design = row
    ? canonical(row.state)
    : {
        output: null,
        boards: boardNames.map((id) => blank(id, follow)),
        locked: [],
        headline_id: null,
      }
  return {
    scope,
    epoch,
    active: false,
    started: !!row,
    seed: design.output ?? undefined,
    design,
    past: [],
    future: [],
    confirmed: row,
  }
}
function revise(old: Session, design: DraftState, typing?: string): Session {
  if (isEqual(old.design, design)) return old
  return {
    ...old,
    started: true,
    design,
    typing,
    past:
      old.design.template && (!typing || typing !== old.typing)
        ? [...old.past.slice(-39), old.design]
        : old.past,
    future: [],
  }
}

export function useStudioDraft(
  work: string,
  base: string,
  layers: LayerOutput | undefined,
  enabled: boolean,
  initialDraft?: string,
) {
  const { owner, list, request } = useDraftRequests(work, base, enabled)
  const scope = [owner, work, base, enabled].join('/')
  const follow = !!layers?.layers.some(
    (layer) =>
      layer.z_index &&
      layer.mode === 'raster' &&
      layer.visible &&
      layer.opacity,
  )
  const [session, set] = useState(() => fresh(scope, follow))
  if (session.scope !== scope) set(fresh(scope, follow, session.epoch + 1))
  const { epoch, active, confirmed, design, started, failure } = session
  const online = useSyncExternalStore(
    onlineListener,
    () => navigator.onLine !== false,
  )
  const [ids] = useState(() => createSubmissionIds<unknown>())
  const inFlight = useRef<string | null>(null)
  const toggleLock = (id: string) =>
    set((old) => {
      const { locked } = old.design
      return {
        ...old,
        started: true,
        design: {
          ...old.design,
          locked: locked.includes(id)
            ? locked.filter((v) => v !== id)
            : [...locked, id],
        },
      }
    })
  const state = useLayerHistory(
    scope + '/' + epoch,
    layers,
    session.seed ?? layers,
    design.locked,
    enabled && !design.template ? toggleLock : undefined,
  )
  const output = state.history?.current ?? null
  const live = useMemo<DraftState>(() => {
    if (design.template) return design
    const titles = output?.layers.filter((layer) => layer.text) ?? []
    const headline_id =
      titles.find((l) => l.layer_id === design.headline_id)?.layer_id ??
      titles[0]?.layer_id ??
      null
    return {
      ...design,
      output,
      headline_id,
      boards:
        headline_id &&
        (!design.headline_id || design.headline_id === headline_id)
          ? design.boards
          : design.boards.map((b) => ({ ...b, title: null })),
    }
  }, [output, design])
  const invalid =
    !!live.template?.fields.some(
      (field) =>
        !field.caption.value.trim() ||
        Object.values(field.overrides).some((value) => !value?.trim()),
    ) ||
    live.boards.some((item) => item.title !== null && !item.title.trim()) ||
    live.output?.layers.some((item) => item.text && !item.text.value.trim()) ===
      true
  const pending =
    enabled &&
    (started || state.dirty) &&
    (!confirmed || !isEqual(live, canonical(confirmed.state)))
  const conflict = isDraftConflict(failure)
  const { mutateAsync, isPending, variables } = request
  const writing =
    isPending && (variables.action === 'save' || variables.action === 'create')
  const busy = isPending && !writing
  const unsynced = pending || writing
  const synced = !!confirmed && !unsynced && !failure && !busy && online
  const submit = useCallback(
    async (task: Parameters<typeof mutateAsync>[0], open = false) => {
      const attempt = scope + '/' + epoch
      if (inFlight.current === attempt) return
      inFlight.current = attempt
      try {
        const saved = await mutateAsync(task)
        if (task.action === 'create')
          ids.confirm([scope, task.content, task.fork, epoch])
        set((old) => {
          if (old.scope !== scope || old.epoch !== epoch) return old
          if (!saved) return fresh(scope, follow, epoch + 1)
          if (task.action === 'get')
            return {
              ...fresh(scope, follow, epoch + 1, saved),
              active: open || old.active || !!saved.state.template,
            }
          // Keep any edits made since dispatch. The response acknowledges only
          // the server's copy, never the current in-memory editing buffer.
          return { ...old, confirmed: saved, failure: undefined, started: true }
        })
      } catch (error) {
        set((old) =>
          old.scope === scope && old.epoch === epoch
            ? { ...old, failure: error }
            : old,
        )
      } finally {
        if (inFlight.current === attempt) inFlight.current = null
      }
    },
    [mutateAsync, scope, epoch, ids, follow],
  )
  const entered = useRef(false)
  useEffect(() => {
    if (
      !enabled ||
      !initialDraft ||
      entered.current ||
      started ||
      state.dirty ||
      !online
    )
      return
    entered.current = true
    void submit({ action: 'get', key: initialDraft }, true)
  }, [enabled, initialDraft, started, state.dirty, online, submit])
  const sync = useCallback(
    (explicitFork = false) => {
      const fork = explicitFork || (!confirmed && !!session.newCopy)
      if (!enabled || !online || invalid || isPending) return
      if (confirmed && !fork) {
        void submit({ action: 'save', draft: confirmed, content: live })
      } else {
        const request_id = ids.request([scope, live, fork, epoch])
        void submit({ action: 'create', content: live, fork, request_id })
      }
    },
    [
      enabled,
      session.newCopy,
      online,
      invalid,
      isPending,
      confirmed,
      submit,
      live,
      ids,
      scope,
      epoch,
    ],
  )
  useEffect(() => {
    if (!pending || invalid || failure || isPending || !online) return
    const timer = window.setTimeout(() => sync(), confirmed ? 420 : 240)
    return () => window.clearTimeout(timer)
  }, [pending, invalid, failure, isPending, online, confirmed, sync])
  const restore = (key: string, open = false) =>
    void submit({ action: 'get', key }, open)
  const startNew = () =>
    set((old) => ({
      ...fresh(scope, follow, old.epoch + 1),
      newCopy: true,
      active: true,
      started: true,
    }))
  const enter = () => {
    if (!enabled || busy) return
    if (!started && !state.dirty && !writing && list.data?.[0]) {
      restore(list.data[0].id, true)
      return
    }
    set((old) => ({ ...old, active: true, started: true }))
  }
  function patch(
    id: BoardId,
    changes: Partial<Omit<LayoutBoard, 'id'>>,
    all = false,
  ) {
    set((old) =>
      revise(old, {
        ...old.design,
        boards: old.design.boards.map((item) =>
          item.id === id || all ? { ...item, ...changes } : item,
        ),
      }),
    )
  }
  const updateField = (field: TemplateField, typing?: string) =>
    set((old) => {
      const template = old.design.template
      if (!template) return old
      return revise(
        old,
        {
          ...old.design,
          template: {
            ...template,
            fields: template.fields.map((item) =>
              item.layer_id === field.layer_id ? field : item,
            ),
          },
        },
        typing,
      )
    })
  const travel = (from: 'past' | 'future') =>
    set((old) => {
      const next = old[from].at(-1)
      if (!next || !old.design.template) return old
      const to = from === 'past' ? 'future' : 'past'
      return {
        ...old,
        design: next,
        [from]: old[from].slice(0, -1),
        [to]: [...old[to], old.design],
        typing: undefined,
      }
    })
  const decide = (decision: Decision, row: LayoutDraft) => {
    if (
      synced &&
      row.id === confirmed?.id &&
      row.revision === confirmed.revision
    )
      void submit({ action: 'decide', draft: row, decision })
  }
  const current = confirmed?.id ?? list.data?.[0]?.id
  const retry = () => {
    if (unsynced) sync()
    else if (
      !confirmed &&
      failure &&
      initialDraft &&
      variables?.action === 'get'
    )
      restore(variables.key, true)
    else if (current) restore(current)
    else {
      set((old) => ({ ...old, failure: undefined }))
      void list.refetch()
    }
  }
  return {
    state,
    enabled,
    list,
    online,
    unsynced,
    conflict,
    busy,
    writing,
    synced,
    invalid,
    active,
    live,
    confirmed,
    failure,
    enter,
    startNew,
    restore,
    patch,
    decide,
    retry,
    current,
    updateField,
    endTyping: () =>
      set((old) => (old.typing ? { ...old, typing: undefined } : old)),
    undo: session.past.length ? () => travel('past') : undefined,
    redo: session.future.length ? () => travel('future') : undefined,
    exit: () =>
      set((old) =>
        old.design.template
          ? fresh(scope, follow, old.epoch + 1)
          : { ...old, active: false },
      ),
    fork: () => sync(true),
    remove: () =>
      confirmed && void submit({ action: 'remove', draft: confirmed }),
    changeTitle: (id: string) =>
      set((old) => ({
        ...old,
        started: true,
        design: {
          ...old.design,
          headline_id: id,
          boards: old.design.boards.map((item) => ({ ...item, title: null })),
        },
      })),
  }
}
export type StudioDraft = ReturnType<typeof useStudioDraft>
