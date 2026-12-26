import * as React from 'react'
import { Tabs as TabsPrimitive } from '@base-ui/react/tabs'
import { cn } from '@/lib/utils'
import {
  segmentedIndicatorClass,
  segmentedItemVariants,
  segmentedListVariants,
} from './segmented-variants'

type TabsVariant = 'underline' | 'segmented'

const TabsVariantContext = React.createContext<TabsVariant>('underline')

export interface TabsProps extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  'defaultValue'
> {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  orientation?: 'horizontal' | 'vertical'
}
export interface TabsListProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: TabsVariant
}
export interface TabsTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  value: string
}
export interface TabsContentProps extends React.HTMLAttributes<HTMLDivElement> {
  value: string
  forceMount?: boolean
}

export const Tabs = React.forwardRef<HTMLDivElement, TabsProps>(
  ({ onValueChange, ...props }, ref) => (
    <TabsPrimitive.Root
      ref={ref}
      {...props}
      onValueChange={(value) => {
        if (typeof value === 'string') onValueChange?.(value)
      }}
    />
  ),
)
Tabs.displayName = 'Tabs'

export const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  TabsListProps
>(({ className, variant = 'underline', children, ...props }, ref) => (
  <TabsVariantContext.Provider value={variant}>
    <TabsPrimitive.List
      ref={ref}
      activateOnFocus
      data-variant={variant}
      className={cn(
        variant === 'segmented'
          ? segmentedListVariants()
          : // DreamJira tab bar: text tabs over a hairline, 16px apart.
            'relative isolate inline-flex min-h-[var(--control-height-lg)] max-w-full items-stretch gap-space-md border-b border-line',
        className,
      )}
      {...props}
    >
      {children}
      <TabsPrimitive.Indicator
        data-slot="sliding-indicator"
        aria-hidden="true"
        className={
          variant === 'segmented'
            ? segmentedIndicatorClass
            : // The tab's own box, so the line stays with a wrapped row.
              'sliding-indicator border-b-2 border-fg'
        }
      />
    </TabsPrimitive.List>
  </TabsVariantContext.Provider>
))
TabsList.displayName = 'TabsList'

export const TabsTrigger = React.forwardRef<
  HTMLButtonElement,
  TabsTriggerProps
>(({ className, ...props }, ref) => {
  const variant = React.useContext(TabsVariantContext)
  // The existing list skips disabled tabs with Arrow, Home and End. A Base
  // UI Tab remains focusable while disabled, so leave unavailable choices
  // outside its roving collection while retaining their accessible role.
  const Trigger = props.disabled ? 'button' : TabsPrimitive.Tab
  return (
    <Trigger
      {...(props.disabled
        ? { role: 'tab', type: 'button' as const, 'aria-selected': false }
        : {})}
      ref={ref}
      className={cn(
        variant === 'segmented'
          ? segmentedItemVariants()
          : [
              // The 2px line overlaps the bar's hairline. It slides on its own.
              '-mb-px inline-flex shrink-0 items-center justify-center gap-space-xs border-b-2 border-transparent px-space-2xs text-sm font-medium whitespace-nowrap text-fg-muted forced-colors:border-0',
              'transition-colors duration-(--motion-fast) motion-reduce:transition-none',
              'focus-ring-inset hover:text-fg focus-visible:rounded-radius-sm',
              'disabled:pointer-events-none disabled:opacity-50',
              'data-active:text-fg',
              "[&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-icon-sm",
            ],
        className,
      )}
      {...props}
    />
  )
})
TabsTrigger.displayName = 'TabsTrigger'

export const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Panel>,
  TabsContentProps
>(({ className, forceMount, ...props }, ref) => (
  <TabsPrimitive.Panel
    keepMounted={forceMount}
    render={(panelProps, state) => {
      // A closing panel stays mounted during its exit. It has already ceded
      // focus and must not share the active panel's layout or scroll area.
      const hidden = state.hidden || state.transitionStatus === 'ending'
      return (
        <div
          {...panelProps}
          hidden={hidden}
          data-state={hidden ? 'inactive' : 'active'}
        />
      )
    }}
    ref={ref}
    className={cn('mt-space-sm focus-ring', className)}
    {...props}
  />
))
TabsContent.displayName = 'TabsContent'
