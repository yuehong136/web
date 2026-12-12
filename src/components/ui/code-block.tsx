/**
 * Adapted from shadcn/ui base-nova (MIT), Copyright (c) 2023 shadcn.
 * https://ui.shadcn.com/r/styles/base-nova/code-block.json
 * The header stays sticky, the code viewport stays mounted during highlighting,
 * and code-block.css handles the scoped Shiki theme, wrapping and folding.
 */
import type * as React from 'react'
import { cn } from '@/lib/utils'

function CodeBlock({
  className,
  variant = 'default',
  size = 'default',
  ...props
}: React.ComponentProps<'div'> & {
  size?: 'default' | 'sm'
  variant?: 'default' | 'destructive'
}) {
  return (
    <div
      data-slot="code-block"
      data-variant={variant}
      data-size={size}
      className={cn(
        'relative flex w-full min-w-0 flex-col overflow-clip rounded-radius-lg border bg-code-bg text-code-fg',
        variant === 'destructive' ? 'border-danger-line' : 'border-line-subtle',
        size === 'sm' ? 'text-xs' : 'text-sm',
        className,
      )}
      {...props}
    />
  )
}

function CodeBlockHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="code-block-header"
      className={cn(
        'flex min-w-0 shrink-0 items-center gap-space-sm text-fg-muted',
        className,
      )}
      {...props}
    />
  )
}

function CodeBlockTitle({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="code-block-title"
      className={cn('min-w-0 truncate text-sm font-medium text-fg', className)}
      {...props}
    />
  )
}

function CodeBlockActions({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="code-block-actions"
      className={cn('ms-auto flex shrink-0 items-center', className)}
      {...props}
    />
  )
}

function CodeBlockContent({
  className,
  children,
  ...props
}: React.ComponentProps<'pre'>) {
  return (
    <pre
      data-slot="code-block-content"
      dir="ltr"
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Long code must be keyboard-scrollable before and after highlighting.
      tabIndex={0}
      className={cn(
        'min-h-0 min-w-0 overflow-auto text-start font-mono focus-ring-inset',
        className,
      )}
      {...props}
    >
      <code data-slot="code-block-code">{children}</code>
    </pre>
  )
}

export {
  CodeBlock,
  CodeBlockHeader,
  CodeBlockTitle,
  CodeBlockActions,
  CodeBlockContent,
}
