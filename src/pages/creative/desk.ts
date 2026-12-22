import type { RunMode } from '@/api/creative-runs'
import isEqual from 'lodash/isEqual'
import { createStore } from 'zustand/vanilla'
import type { Asset, Cut, Revision } from '@/api/creative-document'
import { validateEdit } from './edit-policy'
import {
  clamp,
  duration,
  EditError,
  type Library,
  type SceneEdit,
} from './timeline'

export type View = 'cut' | 'story' | 'board' | 'scenes'
export type ScenePane = 'sceneShots' | 'sceneRoles' | 'sceneLines' | 'sceneRuns'
export type Panel =
  | 'files'
  | 'properties'
  | 'layers'
  | 'agent'
  | 'recipe'
  | 'history'
  | 'export'
  | 'generate'
  | 'gallery'
  | 'source'
export type Trial = {
  kind: 'swap' | 'plan' | 'recipe' | 'revision' | 'layer'
  edit: SceneEdit
  before: Pick<Desk, 'frame' | 'focus' | 'layer' | 'view' | 'right' | 'mobile'>
}
export type Transform = (cut: Cut) => SceneEdit
interface HistoryEntry {
  document: Cut
  focus: string
  frame: number
}
interface Desk {
  base: Revision
  doc: Cut
  view: View
  focus: string
  layer: string
  linkParts: boolean
  source: string
  frame: number
  playing: boolean
  scenePane: ScenePane
  sceneLine: string | null
  sceneTask: {
    id?: string
    mode?: RunMode
    target?: string
    targets?: string[]
    request?: string
  } | null
  loop: { start: number; end: number; cue?: string } | null
  reviewing: { seed?: { revision_id: string; media_id: string } } | null
  reviewDraft: boolean
  directing: boolean
  orchestrating: boolean
  crafting?: boolean
  captureFrom?: string
  trial: Trial | null
  left: boolean
  right: Panel | null
  mobile: 'left' | 'right' | null
  group: string | null
  past: HistoryEntry[]
  future: HistoryEntry[]
  failure: string | null
  committing: boolean
  edit: (fn: Transform, group?: string) => boolean
  audition: (kind: Trial['kind'], fn: Transform) => boolean
  discard: () => void
  adopt: () => void
  undo: (redo?: boolean) => void
  ack: (revision: Revision) => void
  reset: (revision: Revision) => void
  move: (frame: number, focus?: string) => void
  setView: (view: View) => void
  inspect: (panel: Panel | null, mobile?: boolean) => void
}
export type DeskState = Desk
// Compare only at edit boundaries. Playback, navigation and route guards can
// continue to test identity even when a trim was reset by hand or by redo.
function savedCut(base: Revision, doc: Cut) {
  return isEqual(doc, base.document) ? base.document : doc
}
const bounded = (cut: Cut, frame: number) =>
  clamp(Math.round(frame), 0, Math.max(0, duration(cut) - 1))
const selected = (s: Pick<Desk, 'focus' | 'view' | 'layer'>) =>
  s.view === 'board' ? s.layer : s.focus
const capture = (s: Desk): HistoryEntry => ({
  document: s.doc,
  focus: selected(s),
  frame: s.frame,
})
function focusEdit(s: Desk, edit: SceneEdit) {
  const key = edit.focus ?? selected(s)
  const layer = edit.document.board.layers.some((l) => l.id === key)
  const clip =
    edit.document.clips.some((c) => c.id === key) ||
    edit.document.audio.some((a) => a.id === key)
  return {
    frame: bounded(edit.document, edit.frame ?? s.frame),
    // Moving a posed frame to the board keeps the originating shot selected.
    focus: clip ? key : s.view === 'board' || layer ? s.focus : '',
    layer: layer ? key : s.view !== 'board' ? s.layer : '',
    playing: false,
    loop: null,
  }
}

export function createDesk(
  base: Revision,
  library: () => Library,
  view?: View,
) {
  const doc = base.document
  const initialView =
    view ?? (doc.board.layers.length && !duration(doc) ? 'board' : 'cut')
  return createStore<Desk>()((set, get) => {
    const guard = (fn: Transform) => {
      const s = get()
      if (s.committing || s.trial) return
      try {
        const next = fn(s.doc)
        if (next.document === s.doc) return
        validateEdit(s.doc, next.document, library())
        // Unlocking a saved placement must be a separate revision.
        if (s.doc !== s.base.document)
          validateEdit(s.base.document, next.document, library())
        return next
      } catch (error) {
        if (!(error instanceof EditError)) throw error
        set({ failure: error.message, playing: false })
        return
      }
    }
    return {
      base,
      doc,
      view: initialView,
      focus: doc.clips[0]?.id ?? doc.audio[0]?.id ?? '',
      layer: doc.board.layers.at(-1)?.id ?? '',
      linkParts: true,
      source: '',
      frame: 0,
      playing: false,
      reviewing: null,
      reviewDraft: false,
      directing: false,
      orchestrating: false,
      scenePane: 'sceneShots',
      sceneLine: null,
      sceneTask: null,
      loop: null,
      trial: null,
      left: true,
      right: null,
      mobile: null,
      group: null,
      past: [],
      future: [],
      failure: null,
      committing: false,
      edit(fn, group) {
        const next = guard(fn)
        if (!next) return false
        set((s) => ({
          ...focusEdit(s, next),
          doc: savedCut(s.base, next.document),
          failure: null,
          past:
            group && s.group === group
              ? s.past
              : [...s.past.slice(-59), capture(s)],
          group: group ?? null,
          future: [],
        }))
        return true
      },
      audition(kind, fn) {
        const next = guard(fn)
        if (!next) return false
        set((s) => ({
          ...focusEdit(s, next),
          trial: {
            kind,
            edit: next,
            before: {
              frame: s.frame,
              focus: s.focus,
              layer: s.layer,
              view: s.view,
              right: s.right,
              mobile: s.mobile,
            },
          },
          view:
            kind === 'layer' ||
            (kind === 'revision' &&
              (!duration(next.document) ||
                (s.view === 'board' && next.document.board.layers.length > 0)))
              ? 'board'
              : 'cut',
          mobile: null,
          failure: null,
          group: null,
        }))
        return true
      },
      discard() {
        const trial = get().trial
        if (!trial) return
        set({
          ...trial.before,
          trial: null,
          playing: false,
        })
      },
      adopt() {
        const s = get()
        if (!s.trial || s.committing) return
        const { edit, before } = s.trial
        set({
          doc: savedCut(s.base, edit.document),
          directing: false,
          orchestrating: false,
          trial: null,
          right: null,
          mobile: null,
          playing: false,
          past: [
            ...s.past.slice(-59),
            { document: s.doc, frame: before.frame, focus: selected(before) },
          ],
          future: [],
          group: null,
        })
      },
      undo(redo = false) {
        const s = get()
        if (s.trial || s.committing) return
        const next = (redo ? s.future : s.past).at(-1)
        if (!next) return
        const entry = capture(s)
        set({
          ...focusEdit(s, next),
          doc: savedCut(s.base, next.document),
          group: null,
          failure: null,
          past: redo ? [...s.past, entry] : s.past.slice(0, -1),
          future: redo ? s.future.slice(0, -1) : [...s.future, entry],
        })
      },
      ack(base) {
        // The server may normalize field order. Keep a single reference for clean state.
        set((s) => ({
          base,
          doc: base.document,
          group: null,
          committing: false,
          playing: false,
          trial: null,
          past: s.past.filter((item) => canRestore(base, item, library())),
          future: [],
        }))
      },
      reset(base) {
        set((s) => ({
          ...focusEdit(s, { document: base.document, frame: 0 }),
          base,
          doc: base.document,
          committing: false,
          trial: null,
          past: [],
          future: [],
          group: null,
        }))
      },
      move(frame, focus) {
        set((s) => ({
          frame: bounded(s.trial?.edit.document ?? s.doc, frame),
          focus: focus ?? s.focus,
          sceneLine: null,
          loop:
            s.loop && frame >= s.loop.start && frame < s.loop.end
              ? s.loop
              : null,
          playing: false,
          group: null,
        }))
      },
      setView(view) {
        set((s) =>
          s.trial
            ? {}
            : {
                view,
                loop: null,
                group: null,
                playing: false,
                right:
                  s.right === 'properties' ||
                  s.right === 'layers' ||
                  view === 'scenes' ||
                  s.view === 'scenes'
                    ? null
                    : s.right,
                mobile: null,
              },
        )
      },
      inspect(right, mobile = false) {
        set({ right, mobile: right && mobile ? 'right' : null, group: null })
      },
    }
  })
}
function canRestore(base: Revision, item: HistoryEntry, assets: Library) {
  try {
    validateEdit(base.document, item.document, assets)
    return true
  } catch {
    return false
  }
}
export type DeskStore = ReturnType<typeof createDesk>
export const liveDocument = (state: Desk) =>
  state.trial?.edit.document ?? state.doc
export const isDirty = (state: Desk) =>
  !!state.trial || state.base.document !== state.doc
export function libraryOf(assets: Asset[]): Library {
  return new Map(assets.map((asset) => [asset.id, asset]))
}
