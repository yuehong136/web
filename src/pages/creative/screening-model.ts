import { createStore } from 'zustand/vanilla'
import type { Feedback, Mark, PostNote } from '@/api/creative-reviews'
import { clamp, timecode } from './timeline'

export const reviewStatus = {
  open: 'rvOpen',
  changes: 'rvChanges',
  approved: 'rvApproved',
  published: 'rvPublished',
} as const
export type Span = { start: number; end: number }
export const screeningLabel = (version: string, title: string) =>
  title.split(' · ').includes(version) ? title : version + ' · ' + title
export const inSpan = (frame: number, span: Span) =>
  span.start <= frame && frame < span.end
export const stamp = ({ start, end }: Span) =>
  timecode(start) + (end > start + 1 ? ' – ' + timecode(end - 1) : '')
export const atFrame = (frame: number): Span => ({
  start: frame,
  end: frame + 1,
})
export function boundary(
  range: Span | null,
  frame: number,
  side: 'in' | 'out',
): Span {
  return side === 'in'
    ? { start: frame, end: Math.max(range?.end ?? 0, frame + 1) }
    : { start: Math.min(range?.start ?? frame, frame), end: frame + 1 }
}
type Brush = Mark['tool'] | 'move'
const draft = () => ({
  tool: 'move' as Brush,
  marks: [] as Mark[],
  range: null as Span | null,
  reply: null as Feedback | null,
  body: '',
  blocking: false,
  loop: false,
})
type Draft = ReturnType<typeof draft>
export const hasDraft = (s: Draft) =>
  !!(s.body.trim() || s.marks.length || s.reply || s.blocking)
export function notePayload(
  s: Draft & { frame: number },
  guest: boolean,
): PostNote {
  const { start, end } = s.reply ?? s.range ?? atFrame(s.frame)
  return {
    start,
    end,
    body: s.body.trim(),
    thread_id: s.reply?.id ?? null,
    marks: s.reply ? [] : s.marks,
    blocking: !s.reply && !guest && s.blocking,
    to_guest: !guest && !!s.reply?.shared,
  }
}
export function groupNotes(notes: Feedback[]) {
  const roots: Feedback[] = []
  const replies = new Map<string, Feedback[]>()
  for (const n of notes) {
    if (!n.thread_id) {
      roots.push(n)
      continue
    }
    const list = replies.get(n.thread_id) ?? []
    list.push(n)
    replies.set(n.thread_id, list)
  }
  roots.sort((a, b) => a.start - b.start || a.end - b.end)
  return { roots, replies }
}
export function reviewPoint(
  x: number,
  y: number,
  rect: Pick<DOMRect, 'width' | 'height' | 'left' | 'top'>,
) {
  const unit = (n: number, l: number) =>
    clamp(Math.round((10000 * n) / Math.max(1, l)), 0, 10000)
  return [unit(x - rect.left, rect.width), unit(y - rect.top, rect.height)]
}
export function brushCapacity(marks: Mark[]) {
  return marks.length >= 12
    ? 0
    : Math.min(
        512,
        2048 - marks.reduce((total, m) => total + m.points.length, 0),
      )
}
export function dragMark(mark: Mark, point: number[], limit: number): Mark {
  const p = mark.points
  if (mark.tool === 'pin') return { ...mark, points: point }
  if (mark.tool !== 'draw')
    return { ...mark, points: [...p.slice(0, 2), ...point] }
  if (p.at(-2) === point[0] && p.at(-1) === point[1]) return mark
  const next =
    p.length >= limit
      ? p.filter((_, i) => i < 2 || Math.floor(i / 2) % 2 === 0)
      : p
  return { ...mark, points: [...next.slice(0, limit - 2), ...point] }
}
export function validStroke({ points: p, tool }: Mark) {
  if (tool === 'pin') return p.length === 2
  if (p.length < 4) return false
  if (tool === 'box') return p[0] !== p[2] && p[1] !== p[3]
  return p.some((v, i) => v !== p[i % 2])
}
export function createScreen(frames: number) {
  return createStore<ScreenState>((set, get) => ({
    ...draft(),
    frames,
    frame: 0,
    serial: 0,
    selected: '',
    playing: false,
    muted: false,
    spot: null,
    color: 'amber',
    posting: false,
    seek: (frame, play = false) =>
      set((s) => ({
        frame: clamp(Math.round(frame), 0, frames - 1),
        playing: play,
        spot: null,
        serial: s.serial + 1,
      })),
    // Previewing a cut must never silently retime a note or replace I/O marks.
    preview: (spot) =>
      set((s) => ({
        frame: spot.start,
        playing: true,
        spot,
        serial: s.serial + 1,
      })),
    freeze: () =>
      set((s) => ({
        playing: false,
        spot: null,
        range: s.range ?? atFrame(s.frame),
      })),
    toggle: () => {
      const { playing, range, loop, frame, seek } = get()
      if (playing) {
        seek(frame)
        return
      }
      const span = loop && range ? range : { start: 0, end: frames }
      seek(
        !inSpan(frame, span) || frame === span.end - 1 ? span.start : frame,
        true,
      )
    },
    mark: (side) =>
      set((s) =>
        s.reply || s.posting
          ? {}
          : {
              range: boundary(s.range, s.frame, side),
              spot: null,
              playing: false,
              loop: false,
            },
      ),
    jump: (n, reply = false) => {
      const s = get()
      if (reply && (s.posting || hasDraft(s))) return
      s.seek(n.start)
      set({
        selected: n.id,
        ...(reply
          ? { ...draft(), range: { start: n.start, end: n.end }, reply: n }
          : hasDraft(s)
            ? {}
            : {
                loop: n.end - n.start > 1,
                range: { start: n.start, end: n.end },
              }),
      })
    },
    clear: () => set(draft()),
  }))
}
type ScreenState = Draft & {
  frames: number
  frame: number
  serial: number
  selected: string
  playing: boolean
  muted: boolean
  spot: Span | null
  preview: (spot: Span) => void
  posting: boolean
  color: Mark['color']
  seek: (frame: number, play?: boolean) => void
  toggle: () => void
  freeze: () => void
  mark: (side: 'in' | 'out') => void
  jump: (n: Feedback, reply?: boolean) => void
  clear: () => void
}
export type ScreenStore = ReturnType<typeof createScreen>
