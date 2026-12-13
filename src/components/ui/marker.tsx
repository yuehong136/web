/** shadcn/ui Marker (Base UI, MIT), Copyright (c) shadcn.
 * https://ui.shadcn.com/docs/ai-elements/base/checkpoint
 * Adapted imports and semantic colors to the workspace theme. */
import type * as React from 'react'
import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
import './marker.css'

const markerVariants = cva(
  'ui-marker relative flex w-full items-center gap-space-sm text-left text-sm text-fg-muted',
  {
    variants: {
      variant: {
        default: '',
        separator: 'ui-marker-separator',
        border: 'border-b border-line pb-space-sm',
      },
    },
  },
)

function Marker({
  className,
  variant = 'default',
  render,
  ...props
}: useRender.ComponentProps<'div'> & VariantProps<typeof markerVariants>) {
  return useRender({
    defaultTagName: 'div',
    props: mergeProps<'div'>(
      {
        className: cn(markerVariants({ variant, className })),
      },
      props,
    ),
    render,
    state: {
      slot: 'marker',
      variant,
    },
  })
}

function MarkerIcon({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="marker-icon"
      aria-hidden="true"
      className={cn('size-4 shrink-0', className)}
      {...props}
    />
  )
}

function MarkerContent({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="marker-content"
      className={cn('min-w-0 wrap-break-word', className)}
      {...props}
    />
  )
}

export { Marker, MarkerIcon, MarkerContent, markerVariants }
