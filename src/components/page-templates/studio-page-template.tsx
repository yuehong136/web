import type * as React from 'react'
import { cn } from '@/lib/utils'

interface StudioPageTemplateProps extends React.HTMLAttributes<HTMLDivElement> {
  toolbar?: React.ReactNode
  sidePanel?: React.ReactNode
  /** Keep room for an interactive canvas in narrow workspaces. */
  stackPanelOnNarrow?: boolean
  children: React.ReactNode
}

export const StudioPageTemplate: React.FC<StudioPageTemplateProps> = ({
  toolbar,
  sidePanel,
  stackPanelOnNarrow,
  children,
  className,
  ...props
}) => {
  return (
    <div
      className={cn(
        'flex h-full min-h-0 flex-col bg-canvas',
        stackPanelOnNarrow && '@container/studio',
        className,
      )}
      {...props}
    >
      {toolbar}
      <div
        className={cn(
          'flex min-h-0 flex-1',
          stackPanelOnNarrow && '@max-2xl/studio:flex-col',
        )}
      >
        <div className="min-h-0 min-w-0 flex-1 overflow-hidden">{children}</div>
        {sidePanel ? (
          <aside
            className={cn(
              'flex min-h-0 w-80 shrink-0 flex-col border-l border-line',
              stackPanelOnNarrow &&
                '@max-2xl/studio:h-[min(32%,16rem)] @max-2xl/studio:w-full @max-2xl/studio:border-t @max-2xl/studio:border-l-0',
            )}
          >
            {sidePanel}
          </aside>
        ) : null}
      </div>
    </div>
  )
}
