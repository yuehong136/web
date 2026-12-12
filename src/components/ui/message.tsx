/**
 * Adapted from shadcn/ui, base-nova (MIT), Copyright (c) 2023 shadcn.
 * https://ui.shadcn.com/r/styles/base-nova/message.json
 * Use a native article, theme spacing and top-aligned, unclipped avatars.
 * The consumer sets footer padding directly for its action buttons.
 */
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

function Message({
  className,
  align = 'start',
  ...props
}: ComponentProps<'article'> & { align?: 'start' | 'end' }) {
  return (
    <article
      data-slot="message"
      data-align={align}
      className={cn(
        'group/message relative flex w-full min-w-0 gap-space-sm text-sm',
        align === 'end' && 'flex-row-reverse',
        className,
      )}
      {...props}
    />
  )
}

function MessageAvatar({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="message-avatar"
      className={cn(
        'flex w-fit shrink-0 items-center justify-center self-start',
        className,
      )}
      {...props}
    />
  )
}

function MessageContent({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="message-content"
      className={cn(
        'flex w-full min-w-0 flex-col gap-space-sm wrap-anywhere',
        className,
      )}
      {...props}
    />
  )
}

function MessageFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="message-footer"
      className={cn(
        'flex max-w-full min-w-0 flex-wrap items-center px-space-base text-xs font-medium text-fg-muted',
        className,
      )}
      {...props}
    />
  )
}

export { Message, MessageAvatar, MessageContent, MessageFooter }
