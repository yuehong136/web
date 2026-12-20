import { useRef, useState, type KeyboardEvent } from 'react'
import { MAX_MARKS, type EditTask, type EditMark } from '@/api/image-edits'
import {
  moveMark,
  remainingPoints,
  shape,
  supportsTool,
  type Tool,
} from '@/pages/images/edit-geometry'
import type { Session } from '@/pages/images/use-edit-session'

type Snapshot = Pick<EditTask, 'marks' | 'mode' | 'feather_px'>
type History = { past: Snapshot[]; future: Snapshot[]; head: Snapshot }
const snapshot = ({ mode, marks, feather_px }: Snapshot) => ({
  mode,
  marks,
  feather_px,
})
export function useEditMarks(session: Session) {
  const { active: task, item, patch } = session
  const [selected, select] = useState<number>(0)
  const [tool, setTool] = useState<Tool>(task.mode === 'strict' ? 'box' : 'pin')
  const [hidden, hide] = useState(false)
  const [width, setWidth] = useState(800)
  const [zoom, setZoom] = useState(1)
  const [stack, setStack] = useState<History>({
    past: [],
    future: [],
    head: snapshot(task),
  })
  // Drop local undo on a remote change. A server round-trip with identical
  // content should keep the history and focus intact.
  const history =
    JSON.stringify(stack.head) === JSON.stringify(snapshot(task))
      ? stack
      : { past: [], future: [], head: snapshot(task) }
  const list = task.marks
  const amount = remainingPoints(session.tasks)
  const current = supportsTool(task.mode, tool) ? tool : 'box'
  const capacity =
    list.length < MAX_MARKS &&
    amount >= (current === 'box' || current === 'arrow' ? 2 : 1)
  const locked = session.busy || !!session.offer || item?.state === 'accepted'
  const note = useRef<HTMLTextAreaElement>(null)
  const index = Math.max(0, Math.min(selected, list.length - 1))
  const focus = (i: number, edit = false) => {
    select(i)
    if (edit && window.matchMedia('(pointer: fine)').matches)
      requestAnimationFrame(() => note.current?.focus({ preventScroll: false }))
  }
  const record = (
    marks: EditMark[],
    mode = task.mode,
    step = true,
    feather_px = task.feather_px,
  ) => {
    if (locked) return
    const head = { mode, marks, feather_px }
    const past = step
      ? [...history.past.slice(-39), history.head]
      : history.past
    setStack({ past, future: [], head })
    patch({ ...task, ...head })
  }
  const undo = (redo = false) => {
    if (locked) return
    const { past, future } = history
    const source = redo ? future : past
    const head = source[source.length - 1]
    if (!head) return
    setStack({
      past: redo ? [...past, history.head] : past.slice(0, -1),
      future: redo ? future.slice(0, -1) : [...future, history.head],
      head,
    })
    hide(false)
    patch({ ...task, ...head })
    select(Math.max(0, head.marks.length - 1))
  }
  const add = (mark: EditMark, edit = true) => {
    if (locked || !capacity || mark.points.length > amount) return
    record([...list, mark])
    focus(list.length, edit && mark.kind !== 'erase')
  }
  const replace = (i: number, mark: EditMark, step = true) => {
    if (locked || !list[i] || mark === list[i]) return
    record(
      list.map((m, n) => (n === i ? mark : m)),
      task.mode,
      step,
    )
  }
  const remove = (i: number) => {
    if (locked || !list[i]) return
    record(list.filter((_, n) => n !== i))
    select(Math.max(0, i - 1))
  }
  const mode = (next: EditTask['mode']) => {
    if (locked || task.mode === next) return
    record(
      list.filter((m) => supportsTool(next, m.kind)),
      next,
      true,
      next === 'strict' ? 24 : 0,
    )
    select(0)
    hide(false)
    setTool(next === 'strict' ? 'box' : 'pin')
  }
  const shortcuts = (e: KeyboardEvent) => {
    if (
      e.defaultPrevented ||
      e.nativeEvent.isComposing ||
      locked ||
      session.blocked ||
      !(e.target instanceof Element) ||
      !e.currentTarget.contains(e.target)
    )
      return
    const key = e.key.toLowerCase()
    if (e.ctrlKey || e.metaKey) {
      if (key === 's') {
        e.preventDefault()
        void session.sync()
      } else if (
        (key === 'z' || key === 'y') &&
        !e.target.closest('input,textarea,[contenteditable]')
      ) {
        e.preventDefault()
        undo(key === 'y' || e.shiftKey)
      }
    }
  }
  const onCanvasKey = (e: KeyboardEvent) => {
    if (
      locked ||
      hidden ||
      session.blocked ||
      e.nativeEvent.isComposing ||
      e.ctrlKey ||
      e.metaKey
    )
      return
    const delta = e.shiftKey ? 500 : 50
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-delta, 0],
      ArrowRight: [delta, 0],
      ArrowDown: [0, delta],
      ArrowUp: [0, -delta],
    }
    const selected = list[index]
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      const mark = shape(
        current,
        [
          { x: 4000, y: 4000 },
          { x: 6000, y: 6000 },
        ],
        width,
      )
      if (mark) add(mark, false)
    } else if (selected && (e.key === 'Backspace' || e.key === 'Delete')) {
      e.preventDefault()
      remove(index)
    } else if (selected && e.key in moves) {
      e.preventDefault()
      replace(index, moveMark(selected, ...moves[e.key]))
    }
  }
  return {
    task,
    current,
    tool: (next: Tool) => {
      setTool(next)
      hide(false)
    },
    hidden,
    hide,
    width,
    setWidth,
    zoom,
    setZoom,
    capacity,
    amount,
    index,
    focus,
    note,
    history,
    locked,
    undo,
    add,
    remove,
    replace,
    mode,
    feather: (value: number) => record(list, task.mode, false, value),
    clear: () => record([]),
    shortcuts,
    onCanvasKey,
  }
}
export type Marks = ReturnType<typeof useEditMarks>
