import * as React from 'react'
import { cn } from '@/lib/utils'
import './scroll-area.css'

export interface ScrollAreaProps extends React.HTMLAttributes<HTMLDivElement> {
  viewportClassName?: string
  viewportRef?: React.Ref<HTMLDivElement>
}

export const ScrollArea: React.FC<ScrollAreaProps> = ({
  className,
  viewportClassName,
  viewportRef,
  children,
  ...props
}) => {
  return (
    <div className={cn('relative overflow-hidden', className)} {...props}>
      <div
        ref={viewportRef}
        className={cn(
          'scroll-area-viewport scrollbar-thin h-full w-full scrollbar-thumb-line-strong scrollbar-track-fill-muted overflow-auto',
          viewportClassName,
        )}
      >
        {children}
      </div>
    </div>
  )
}
