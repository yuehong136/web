import type * as React from 'react'
import { cn } from '@/lib/utils'

interface StudioPageTemplateProps extends React.HTMLAttributes<HTMLDivElement> {
  toolbar?: React.ReactNode
  sidePanel?: React.ReactNode
  children: React.ReactNode
}

export const StudioPageTemplate: React.FC<StudioPageTemplateProps> = ({
  toolbar,
  sidePanel,
  children,
  className,
  ...props
}) => {
  return (
    <div
      className={cn('flex h-full min-h-0 flex-col bg-canvas', className)}
      {...props}
    >
      {toolbar}
      <div className="flex min-h-0 flex-1">
        <div className="min-h-0 min-w-0 flex-1 overflow-hidden">{children}</div>
        {sidePanel ? (
          <aside className="flex min-h-0 w-80 shrink-0 flex-col border-l border-line">
            {sidePanel}
          </aside>
        ) : null}
      </div>
    </div>
  )
}
