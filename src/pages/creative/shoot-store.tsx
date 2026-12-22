import { createContext, useContext, type ReactNode } from 'react'
import { createStore, useStore } from 'zustand'
import type { EditMark } from '@/api/image-edits'
import type { EditSkill, Knobs } from './skill-model'
import type { SkillSource } from '@/api/creative-recipes'
import type { ShootModel } from '@/api/creative-shoots'
import {
  activeRegion,
  createSetup,
  selectRoute,
  chosen,
  type Sample,
  type Setup,
  type Subject,
} from './direction'
import {
  setBoundary,
  putKey,
  resizeKeys,
  type Aim,
  type Window,
} from './take-window'
import { clamp } from './timeline'

export type PreviewPick = { id: string; index: number }
export type StudioDraft = Setup & {
  source: Subject
  skillChoice?: string
  skillTrace?: SkillSource
  skillInputs?: Record<string, Knobs>
  skillEdit?: EditSkill
  skillUndo?: { before: Aim[]; applied: Aim[]; crop?: number }
  playing: boolean
  history: boolean
  suggestionUndo?: { prior: Sample[]; applied: Sample[]; index: number }
  preview: PreviewPick | null
  hidden: boolean
  seek: (n: number, live?: boolean) => void
  edge: (side: 'start' | 'end', value: number) => void
  setRange: (range: Window) => void
  aim: (key: Aim) => void
  ink: (marks: EditMark[], selected?: number) => void
  selectInk: (index: number) => void
  undoInk: (redo?: boolean) => void
  samplePatch: (delta: Partial<Sample>) => void
}

export function createShoot(source: Subject, at: number, models: ShootModel[]) {
  const setup = createSetup(source, at)
  for (const a of ['edit', 'motion'] as const) {
    const model = chosen(setup, a, models)
    if (model) Object.assign(setup, selectRoute(model, setup, a))
  }
  if (!chosen(setup, 'edit', models)) {
    if (source.layer) setup.operation = 'layout'
    else if (
      chosen(setup, 'motion', models) &&
      source.size[0] !== source.size[1]
    )
      setup.operation = 'motion'
    else setup.operation = 'camera'
  }
  return createStore<StudioDraft>()((set, get) => ({
    ...setup,
    source,
    history: false,
    preview: null,
    playing: false,
    hidden: false,
    seek(n, live = false) {
      const range = get().range
      set({
        range: {
          ...range,
          frame: clamp(Math.round(n), range.start, range.end - 1),
        },
        playing: live,
      })
    },
    setRange(range) {
      set({ range, keys: resizeKeys(get().keys, range), playing: false })
    },
    edge(side, n) {
      const s = get()
      s.setRange(setBoundary(s.range, side, n, source.length))
    },
    aim(key) {
      set({ keys: putKey(get().keys, key), playing: false })
    },
    ink(marks, selected) {
      const s = get(),
        mode = activeRegion(s)
      if (!mode || marks.length > 12 || marks === s[mode].marks) return
      const h = s[mode]
      set({
        [mode]: {
          marks,
          selected: selected ?? marks.length - 1,
          undo: [...h.undo.slice(-39), h.marks],
          redo: [],
        },
        playing: false,
      })
    },
    selectInk(index) {
      const s = get(),
        mode = activeRegion(s)
      if (mode) set({ [mode]: { ...s[mode], selected: index }, playing: false })
    },
    undoInk(redo = false) {
      const s = get(),
        mode = activeRegion(s)
      if (!mode) return
      const h = s[mode],
        from = redo ? 'redo' : 'undo',
        to = redo ? 'undo' : 'redo'
      const marks = h[from].at(-1)
      if (marks)
        set({
          [mode]: {
            marks,
            selected: marks.length - 1,
            [from]: h[from].slice(0, -1),
            [to]: [...h[to], h.marks],
          },
          playing: false,
        })
    },
    samplePatch(delta) {
      const s = get()
      set({
        samples: s.samples.map((v, i) =>
          i === s.sample ? { ...v, ...delta } : v,
        ),
      })
    },
  }))
}
type Store = ReturnType<typeof createShoot>
const Session = createContext<Store | null>(null)
export function TakeSession({
  children,
  store,
}: {
  children: ReactNode
  store: Store
}) {
  return <Session.Provider value={store}>{children}</Session.Provider>
}
export function useTake() {
  const store = useContext(Session)
  if (!store) throw new Error('Studio trial unavailable')
  return store
}
export function useSetup<T>(selector: (s: StudioDraft) => T) {
  return useStore(useTake(), selector)
}
export function useInk() {
  const s = useSetup((v) => v[activeRegion(v) ?? 'mask'])
  return { ...s, mark: s.marks[s.selected] }
}
