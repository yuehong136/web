/**
 * Adapted from shadcn/ui base-nova (MIT), Copyright (c) 2023 shadcn.
 * https://ui.shadcn.com/r/styles/base-nova/attachment.json
 * Keep horizontal file rows, local tokens, list semantics and safe form actions.
 */
import type * as React from 'react'
import { cn } from '@/lib/utils'

import { Button } from '@/components/ui/button'

function Attachment({
  className,
  state = 'done',
  ...props
}: React.ComponentProps<'div'> & {
  state?: 'uploading' | 'error' | 'done'
}) {
  return (
    <div
      data-slot="attachment"
      data-state={state}
      className={cn(
        'relative flex w-full min-w-0 items-center gap-space-sm rounded-radius-lg border border-line-subtle bg-surface px-space-sm py-space-sm text-sm text-fg data-[state=error]:border-danger-line',
        className,
      )}
      {...props}
    />
  )
}

function AttachmentMedia({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="attachment-media"
      className={cn(
        'flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-radius-md',
        className,
      )}
      {...props}
    />
  )
}

function AttachmentContent({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="attachment-content"
      className={cn('max-w-full min-w-0 flex-1 leading-tight', className)}
      {...props}
    />
  )
}

function AttachmentTitle({
  className,
  ...props
}: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="attachment-title"
      className={cn('block max-w-full min-w-0 truncate font-medium', className)}
      {...props}
    />
  )
}

function AttachmentDescription({
  className,
  ...props
}: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="attachment-description"
      className={cn(
        'mt-0.5 block max-w-full min-w-0 truncate text-xs text-fg-muted',
        className,
      )}
      {...props}
    />
  )
}

function AttachmentActions({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="attachment-actions"
      className={cn('flex shrink-0 items-center', className)}
      {...props}
    />
  )
}

function AttachmentAction({
  className,
  variant,
  size = 'icon-sm',
  ...props
}: React.ComponentProps<typeof Button>) {
  return (
    <Button
      data-slot="attachment-action"
      type="button"
      variant={variant ?? 'ghost'}
      size={size}
      className={cn(className)}
      {...props}
    />
  )
}

function AttachmentGroup({ className, ...props }: React.ComponentProps<'ul'>) {
  return (
    <ul
      data-slot="attachment-group"
      className={cn(
        'scrollbar-none flex min-w-0 snap-x snap-mandatory scroll-px-space-base items-center gap-space-md overflow-x-auto overscroll-x-contain px-space-base py-space-base',
        className,
      )}
      {...props}
    />
  )
}

export {
  Attachment,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentContent,
  AttachmentTitle,
  AttachmentDescription,
  AttachmentActions,
  AttachmentAction,
}
