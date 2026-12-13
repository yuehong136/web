/**
 * shadcn/ui PlanBasic and TodoQueue (Base UI, MIT), Copyright (c) shadcn.
 * https://ui.shadcn.com/docs/ai-elements/base/plan
 * https://ui.shadcn.com/docs/ai-elements/base/queue
 * Keep the example's nested traces. Domain views own status, counts and actions.
 */
import { useState, type ReactNode } from 'react'
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from '@/components/ui/trace'
import './task-group.css'

export function TaskGroup({
  title,
  icon,
  description,
  actions,
  autoOpen = true,
  children,
}: {
  title: string
  icon: ReactNode
  description?: ReactNode
  actions?: ReactNode
  autoOpen?: boolean
  children: ReactNode
}) {
  // A completed queue starts folded. Reveal new work once, then keep the
  // reader's choice across progress updates, completion and failures.
  const [open, setOpen] = useState<boolean | null>(autoOpen ? true : null)
  if (open === null && autoOpen) setOpen(true)
  return (
    <TraceCollapsible open={open ?? autoOpen} onOpenChange={setOpen}>
      <div className="flex min-w-0 flex-wrap items-center gap-x-space-sm">
        <TraceCollapsibleTrigger
          type="button"
          className="min-h-9 flex-auto justify-between gap-space-sm px-space-xs hover:bg-fill-hover"
        >
          <TraceLine className="w-full flex-wrap gap-y-space-xs">
            <TraceIcon>{icon}</TraceIcon>
            <TraceTitle className="font-medium whitespace-normal text-fg">
              {title}
            </TraceTitle>
            {description != null && (
              <TraceDescription className="min-w-0 shrink text-xs">
                {description}
              </TraceDescription>
            )}
          </TraceLine>
        </TraceCollapsibleTrigger>
        {actions}
      </div>
      <TraceCollapsibleContent
        keepMounted
        className="ms-3 mt-0 mb-space-xs ps-space-sm"
      >
        <Trace className="gap-space-xs">{children}</Trace>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  )
}

/** Native progress semantics, with the same track and fill in each browser. */
export function TaskProgress({
  value,
  max,
  label,
  description,
}: {
  value: number
  max: number
  label: string
  description?: string
}) {
  return (
    <progress
      aria-label={label}
      aria-valuetext={description}
      max={max}
      value={value}
      className="task-progress block h-1.5 w-full appearance-none overflow-hidden rounded-radius-full border-0 bg-fill-pressed"
    />
  )
}
