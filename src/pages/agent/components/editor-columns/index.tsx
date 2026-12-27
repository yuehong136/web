import type { CSSProperties, ReactNode } from 'react'
import './editor-columns.css'
import type { EditorColumnsState } from './use-editor-columns'

/**
 * The canvas with what stands beside it. A single column on the right holds
 * the rail, or the form of the open node, or room for the run panel, which
 * comes in from the edge of the window; it changes its width, and the canvas
 * takes the rest. The rail stays mounted, also while it is closed: it keeps its
 * scroll position and is still there while the column closes over it.
 */
export function EditorColumns({
  columns,
  rail,
  children,
}: {
  columns: EditorColumnsState
  rail?: ReactNode
  children: ReactNode
}) {
  const { measured, row, setSlot, stacked, covered, docked, form, side } =
    columns
  return (
    <div
      ref={row}
      className="editor-columns"
      data-layout={stacked ? 'stacked' : 'columns'}
    >
      {/* The flow fits itself into the width it finds when it mounts. */}
      <div className="editor-columns-canvas">{measured && children}</div>
      <div
        className="editor-columns-side"
        style={
          {
            '--form': `${form}px`,
            // Follows while the edge of the form is dragged.
            '--side': docked
              ? `calc(var(--form) + ${side - form}px)`
              : `${side}px`,
          } as CSSProperties
        }
      >
        <div className="editor-columns-clip">
          {rail && (
            <div className="editor-columns-rail" inert={covered}>
              {rail}
            </div>
          )}
          <div ref={setSlot} className="editor-columns-form" />
        </div>
      </div>
    </div>
  )
}
