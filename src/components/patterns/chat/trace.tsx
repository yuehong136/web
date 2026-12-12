import type { ReactNode } from 'react'
import { ListChecks } from 'lucide-react'
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from '@/components/ui/trace'

/** Only the observed summary is live. Keep the steps mounted so folding the
 * run during streaming doesn't discard a reader's choice on individual steps. */
export function RunTrace({
  title,
  summary,
  icon = <ListChecks />,
  onOpenChange,
  children,
  contentClassName,
}: {
  title: string
  summary: ReactNode
  icon?: ReactNode
  onOpenChange?: (open: boolean) => void
  children: ReactNode
  contentClassName?: string
}) {
  const heading = (
    <TraceLine>
      <TraceIcon className="text-ai-fg">{icon}</TraceIcon>
      <TraceTitle className="sr-only">{title}</TraceTitle>
      <span className="run-trace-summary" aria-live="polite" aria-atomic="true">
        {summary}
      </span>
    </TraceLine>
  )
  if (children == null)
    return (
      <Trace className="run-trace run-step-heading justify-center">
        {heading}
      </Trace>
    )

  return (
    <Trace>
      <TraceCollapsible className="run-trace" onOpenChange={onOpenChange}>
        <TraceCollapsibleTrigger className="run-step-heading">
          {heading}
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent keepMounted className={contentClassName}>
          {children}
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  )
}
