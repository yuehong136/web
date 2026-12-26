'use client'

import * as React from 'react'
import { Accordion as AccordionPrimitive } from '@base-ui/react/accordion'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { disclosurePanelClass } from './disclosure-motion'

type AccordionProps = Omit<
  React.HTMLAttributes<HTMLDivElement>,
  'defaultValue'
> &
  (
    | { type: 'single'; collapsible: true; defaultValue?: string }
    | { type: 'multiple'; defaultValue?: string[] }
  )

function Accordion(props: AccordionProps) {
  if (props.type === 'multiple') {
    const { type: _type, ...rest } = props
    return <AccordionPrimitive.Root multiple {...rest} />
  }
  const {
    type: _type,
    collapsible: _collapsible,
    defaultValue,
    ...rest
  } = props
  return (
    <AccordionPrimitive.Root
      defaultValue={defaultValue === undefined ? [] : [defaultValue]}
      {...rest}
    />
  )
}

const AccordionItem = React.forwardRef<
  React.ElementRef<typeof AccordionPrimitive.Item>,
  React.HTMLAttributes<HTMLDivElement> & { value: string }
>(({ className, ...props }, ref) => (
  <AccordionPrimitive.Item
    ref={ref}
    className={cn('border-b border-line', className)}
    {...props}
  />
))
AccordionItem.displayName = 'AccordionItem'

const AccordionTrigger = React.forwardRef<
  React.ElementRef<typeof AccordionPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<'button'>
>(({ className, children, ...props }, ref) => (
  <AccordionPrimitive.Header className="flex">
    <AccordionPrimitive.Trigger
      ref={ref}
      className={cn(
        'flex flex-1 items-center justify-between py-space-base font-medium transition-all hover:underline [&[data-panel-open]>svg]:rotate-180',
        className,
      )}
      {...props}
    >
      {children}
      <ChevronDown className="size-4 shrink-0 transition-transform duration-(--motion-panel) ease-(--ease-out)" />
    </AccordionPrimitive.Trigger>
  </AccordionPrimitive.Header>
))
AccordionTrigger.displayName = 'AccordionTrigger'

const AccordionContent = React.forwardRef<
  React.ElementRef<typeof AccordionPrimitive.Panel>,
  React.ComponentPropsWithoutRef<'div'>
>(({ className, children, ...props }, ref) => (
  <AccordionPrimitive.Panel
    ref={ref}
    className={cn(disclosurePanelClass, 'h-(--accordion-panel-height) text-sm')}
    {...props}
  >
    <div className={cn('pt-0 pb-space-base', className)}>{children}</div>
  </AccordionPrimitive.Panel>
))
AccordionContent.displayName = 'AccordionContent'

export { Accordion, AccordionItem, AccordionTrigger, AccordionContent }
