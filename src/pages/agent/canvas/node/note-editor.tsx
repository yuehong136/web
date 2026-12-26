import { useViewportStore } from '@xyflow/react'
import { StickyNote } from 'lucide-react'
import {
  useLayoutEffect,
  useRef,
  type FocusEvent,
  type KeyboardEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Textarea } from '@/components/ui/textarea'
import useGraphStore from '../../store'
import type { RAGFlowNodeType } from '../../types'
import { nodeElement, useCanvasState } from '../canvas-state'

/** Between the editor and the edge of the canvas, in pixels. */
const EDGE = 8

/** Draws the editor at its real size and inside the canvas, however far the
 * canvas is zoomed out, wherever the note lies and however long it gets. */
function useReadableSize(measured: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const [x, y, zoom] = useViewportStore((state) => state.transform)
  useLayoutEffect(() => {
    const editor = ref.current
    const node = editor?.closest('.react-flow__node')
    const flow = editor?.closest('.react-flow')
    if (!editor || !node || !flow) return
    const place = () => {
      const note = node.getBoundingClientRect()
      if (!note.width) return
      const pane = flow.getBoundingClientRect()
      const bottom =
        flow.querySelector('.react-flow__controls')?.getBoundingClientRect()
          .top ?? pane.bottom
      const scale = Math.max(
        1,
        Math.min(1 / zoom, (pane.width - 2 * EDGE) / note.width),
      )
      const width = note.width * scale
      const height = editor.offsetHeight * zoom * scale
      const within = (at: number, from: number, to: number) =>
        Math.max(from + EDGE, Math.min(at, to - EDGE))
      const left = within(
        note.left + (note.width - width) / 2,
        pane.left,
        pane.right - width,
      )
      const top = within(note.top, pane.top, bottom - height)
      editor.style.transform = `translate(${(left - note.left) / zoom}px, ${(top - note.top) / zoom}px) scale(${scale})`
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(editor)
    return () => observer.disconnect()
  }, [measured, x, y, zoom])
  return ref
}

/** Writes both fields as one change, or nothing when they are as they were. */
function save(id: string, title: string, text: string) {
  const { getNode, updateNode } = useGraphStore.getState()
  const node = getNode(id)
  if (!node) return
  const { data } = node
  const form = data.form as { text?: string } | undefined
  // A note always has a name; clearing it keeps the old one.
  const name = title.trim() || data.name
  if (name === data.name && text === (form?.text ?? '')) return
  updateNode({
    ...node,
    data: { ...data, name, form: { ...form, text } },
  } as RAGFlowNodeType)
}

/**
 * The two fields of a note. Leaving them keeps what was typed; so does Escape.
 * `measured` turns true when React Flow has shown the node: until then a new
 * note is hidden and cannot take the focus.
 */
export function NoteEditor({
  id,
  name,
  text,
  measured,
}: {
  id: string
  name: string
  text: string
  measured: boolean
}) {
  const { t } = useTranslation()
  const editor = useReadableSize(measured)
  const titleField = useRef<HTMLInputElement>(null)
  const textField = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    if (!measured) return
    const field = useCanvasState.getState().noteField
    const start = field === 'title' ? titleField.current : textField.current
    if (!start) return
    start.focus({ preventScroll: true })
    if (field === 'title') start.select()
    else start.setSelectionRange(start.value.length, start.value.length)
  }, [measured])

  const onBlur = ({ currentTarget, relatedTarget }: FocusEvent) => {
    if (currentTarget.contains(relatedTarget as Node | null)) return
    save(id, titleField.current?.value ?? '', textField.current?.value ?? '')
    // Going to another window is not the end: the browser puts the focus back.
    if (document.hasFocus() && useCanvasState.getState().editingNoteId === id)
      useCanvasState.setState({ editingNoteId: '' })
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    const isDone =
      event.key === 'Escape' ||
      (event.key === 'Enter' && (event.metaKey || event.ctrlKey))
    if (isDone) {
      event.preventDefault()
      event.stopPropagation()
      // The fields lose the focus, and with that they are saved.
      nodeElement(id)?.focus({ preventScroll: true })
    } else if (event.key === 'Enter' && event.target === titleField.current) {
      event.preventDefault()
      textField.current?.focus({ preventScroll: true })
    }
  }

  return (
    <div
      ref={editor}
      role="group"
      aria-label={name}
      data-note-editor=""
      className="nodrag nopan nowheel nokey flex min-h-full w-full origin-top-left flex-col gap-space-xs rounded-radius-lg border-2 border-warning-solid bg-warning-soft p-space-base shadow-elevation-medium transition-transform motion-reduce:transition-none"
      onBlur={onBlur}
      onKeyDown={onKeyDown}
    >
      <div className="flex items-center gap-space-sm text-warning-fg">
        <StickyNote aria-hidden className="size-icon-sm shrink-0" />
        {/* eslint-disable-next-line no-restricted-syntax -- The title is typed in place on the card; the shared Input brings its own box and ring. */}
        <input
          ref={titleField}
          defaultValue={name}
          aria-label={t('agent.canvas.note.title')}
          placeholder={name}
          className="min-w-0 flex-1 border-0 bg-transparent p-0 text-sm font-semibold outline-hidden placeholder:text-fg-subtle focus:ring-0"
        />
      </div>
      <Textarea
        ref={textField}
        variant="chat"
        defaultValue={text}
        rows={4}
        aria-label={t('agent.canvas.note.text')}
        placeholder={t('agent.canvas.note.placeholder')}
        className="field-sizing-content max-h-80 min-h-[4lh] flex-1 p-0 text-xs leading-relaxed text-fg outline-hidden placeholder:text-fg-subtle focus:ring-0"
      />
    </div>
  )
}
