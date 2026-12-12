/**
 * Adapted from shadcn/ui base-nova (MIT), Copyright (c) 2023 shadcn.
 * https://ui.shadcn.com/r/styles/base-nova/bubble.json
 * User messages use the muted variant. Keep rich content and focus outlines
 * visible inside the bubble, without an interactive wrapper.
 */
import type * as React from 'react'
import { cn } from '@/lib/utils'

function Bubble({
  align = 'start',
  className,
  ...props
}: React.ComponentProps<'div'> & {
  align?: 'start' | 'end'
}) {
  return (
    <div
      data-slot="bubble"
      data-variant="muted"
      data-align={align}
      className={cn(
        'group/bubble relative flex w-fit max-w-full min-w-0 flex-col gap-1',
        align === 'end' && 'self-end',
        className,
      )}
      {...props}
    />
  )
}

function BubbleContent({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="bubble-content"
      className={cn('w-fit max-w-full min-w-0 wrap-anywhere', className)}
      {...props}
    />
  )
}

export { Bubble, BubbleContent }
