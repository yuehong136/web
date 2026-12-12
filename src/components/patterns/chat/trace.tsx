import type { ReactNode } from 'react'
import { ChevronRight, ListChecks } from 'lucide-react'

/**
 * The AI Elements Trace pattern: a summary followed by observed steps.
 * Native disclosure keeps keyboard support and the reader's choice while
 * steps arrive. The summary is the only live region for folded activity.
 */
export function Trace({
  title,
  summary,
  children,
}: {
  title: string
  summary: ReactNode
  children: ReactNode
}) {
  return (
    <details className="run-trace">
      <summary className="run-step-heading">
        <ListChecks aria-hidden className="size-icon-sm shrink-0 text-ai-fg" />
        <span className="sr-only">{title}</span>
        <span
          className="run-trace-summary"
          aria-live="polite"
          aria-atomic="true"
        >
          {summary}
        </span>
        <ChevronRight
          aria-hidden
          className="run-step-chevron size-icon-xs shrink-0"
        />
      </summary>
      <ol className="run-steps">{children}</ol>
    </details>
  )
}
