import { Fragment, type ReactNode } from 'react'
import { useIsPhone } from '@/hooks/use-media-query'
import './toolbar-row.css'

/**
 * A group of controls inside a wrapping toolbar. On wide screens they wrap with
 * it; on phones they are one row under the rest, which scrolls sideways.
 */
export function ToolbarRow({
  children,
  after,
}: {
  children: ReactNode
  /** The controls that follow the group on wide screens. */
  after?: ReactNode
}) {
  const phone = useIsPhone()
  const row = (
    <div key="row" data-slot="toolbar-row" className="toolbar-row">
      {children}
    </div>
  )
  const rest = <Fragment key="after">{after}</Fragment>
  // Moved in the document, not by CSS: the Tab key goes by the document.
  return phone ? [rest, row] : [row, rest]
}
