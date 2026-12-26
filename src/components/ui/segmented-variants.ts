import { cva } from 'class-variance-authority'
import './sliding-indicator.css'

/**
 * A subtle track with a 2px inset
 * and a raised surface for the chosen item. Shared with the segmented
 * variant of Tabs so view switches and section tabs look the same.
 */
export const segmentedListVariants = cva(
  'relative isolate inline-flex max-w-full items-center gap-space-2xs rounded-radius-md bg-sunken p-space-2xs',
  {
    variants: {
      disabled: { true: 'cursor-not-allowed opacity-50', false: '' },
    },
    defaultVariants: { disabled: false },
  },
)

/** The raised surface. Its hairline is an outline to survive forced colours. */
export const segmentedIndicatorClass =
  'sliding-indicator rounded-radius-sm bg-surface outline-1 outline-line'

export const segmentedItemVariants = cva(
  [
    'inline-flex min-w-0 shrink-0 items-center justify-center gap-space-xs rounded-radius-sm px-space-sm text-sm font-medium whitespace-nowrap text-fg-muted',
    'transition-colors duration-(--motion-fast) motion-reduce:transition-none',
    // Only while focused: forced colours draw a hidden outline on every item.
    'hover:text-fg focus-visible:ring-2 focus-visible:ring-line-focus focus-visible:outline-hidden',
    'disabled:pointer-events-none disabled:opacity-50',
    'data-active:text-fg data-checked:text-fg',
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
