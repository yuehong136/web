import { cva } from 'class-variance-authority'

/**
 * A subtle track with a 2px inset
 * and a raised surface for the chosen item. Shared with the segmented
 * variant of Tabs so view switches and section tabs look the same.
 */
export const segmentedListVariants = cva(
  'inline-flex max-w-full items-center gap-space-2xs rounded-radius-md bg-sunken p-space-2xs',
  {
    variants: {
      disabled: { true: 'cursor-not-allowed opacity-50', false: '' },
    },
    defaultVariants: { disabled: false },
  },
)

export const segmentedItemVariants = cva(
  [
    'inline-flex min-w-0 shrink-0 items-center justify-center gap-space-xs rounded-radius-sm px-space-sm text-sm font-medium whitespace-nowrap text-fg-muted',
    'transition-colors duration-(--motion-fast) outline-hidden motion-reduce:transition-none',
    'hover:text-fg focus-visible:ring-2 focus-visible:ring-line-focus',
    'disabled:pointer-events-none disabled:opacity-50',
    'data-active:bg-surface data-active:text-fg data-active:ring-1 data-active:ring-line',
    'data-checked:bg-surface data-checked:text-fg data-checked:ring-1 data-checked:ring-line',
    "[&_svg:not([class*='size-'])]:size-icon-sm [&_svg]:shrink-0",
  ],
  {
    variants: {
      size: {
        sm: 'h-[calc(var(--control-height-sm)-var(--space-xs))]',
        md: 'h-[calc(var(--control-height)-var(--space-xs))]',
      },
      iconOnly: { true: 'aspect-square px-0', false: '' },
    },
    defaultVariants: { size: 'md', iconOnly: false },
  },
)
