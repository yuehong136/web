import { NodeResizeControl, type NodeProps } from '@xyflow/react'
import { StickyNote } from 'lucide-react'
import { lazy, memo, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { Operator } from '../../constant'
import { useCanvasLocked } from '../../hooks/use-canvas-locked'
import useGraphStore from '../../store'
import { editNote, useCanvasState } from '../canvas-state'
import { NoteEditor } from './note-editor'
import { controlStyle, ResizeIcon } from './resize-icon'
import { ToolBar } from './toolbar'

const NoteMarkdown = lazy(() => import('./note-markdown'))

function InnerNoteNode({ id, data, selected, width }: NodeProps) {
  const { t } = useTranslation()
  const locked = useCanvasLocked()
  const editing = useCanvasState((state) => state.editingNoteId === id)
  // Only resizing gives a note a width; until then its height follows the text.
  const resized = useGraphStore((state) => !!state.getNode(id)?.width)
  const [scrolls, setScrolls] = useState(false)
  const name = data.name as string
  const text = (data.form as { text?: string } | undefined)?.text ?? ''
  const frame = cn('h-full', resized ? 'w-full' : 'w-72')

  if (editing && !locked)
    return (
      <div className={frame}>
        <NoteEditor id={id} name={name} text={text} measured={!!width} />
      </div>
    )

  const card = (
    <section
      aria-label={name}
      className={cn(
        'note-drag-handle flex h-full min-h-[100px] min-w-[200px] flex-col rounded-radius-lg border-2 bg-warning-soft p-space-base shadow-elevation-low transition-[border-color,box-shadow] hover:shadow-elevation-medium motion-reduce:transition-none',
        selected ? 'border-warning-solid' : 'border-warning-line',
        !locked && 'cursor-move',
      )}
      onDoubleClick={(event) => {
        const target = event.target as Element
        if (locked || target.closest('a')) return
        editNote(id, target.closest('[data-note-title]') ? 'title' : 'text')
      }}
    >
      <div
        data-note-title=""
        className="mb-space-sm flex shrink-0 items-center gap-space-sm text-warning-fg"
      >
        <StickyNote aria-hidden className="size-icon-sm shrink-0" />
        <div className="truncate text-sm font-semibold" title={name}>
          {name}
        </div>
      </div>
      <div
        className={cn(
          'scroll-area min-h-0 flex-1 overflow-y-auto text-xs text-fg',
          // The wheel reads on in a note that was picked, and zooms otherwise.
          selected && scrolls && 'nowheel',
        )}
        onPointerEnter={({ currentTarget: area }) =>
          setScrolls(area.scrollHeight > area.clientHeight)
        }
      >
        {text.trim() ? (
          <Suspense
            fallback={<div className="whitespace-pre-wrap">{text}</div>}
          >
            <NoteMarkdown text={text} />
          </Suspense>
        ) : (
          !locked && (
            <span className="text-fg-subtle">
              {t('agent.canvas.note.empty')}
            </span>
          )
        )}
      </div>
      {selected && !locked && (
        <NodeResizeControl style={controlStyle} minWidth={200} minHeight={100}>
          <ResizeIcon />
        </NodeResizeControl>
      )}
    </section>
  )

  if (locked) return <div className={frame}>{card}</div>
  return (
    <ToolBar
      id={id}
      label={Operator.Note}
      selected={selected}
      showCopy
      className={frame}
    >
      {card}
    </ToolBar>
  )
}

export const NoteNode = memo(InnerNoteNode)
