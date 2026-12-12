import type { ReactNode } from 'react'
import {
  TraceCollapsible,
  TraceCollapsibleTrigger,
  TraceCollapsibleContent,
  TraceLine,
  TraceTitle,
  TraceIcon,
} from '@/components/ui/trace'
import './runtime-timeline.css'

export type RuntimeTimelineStatus = 'loading' | 'success' | 'error' | 'abort'

export interface RuntimeTimelineItem {
  key: string
  title: ReactNode
  description?: ReactNode
  status: RuntimeTimelineStatus
  /** Pulses the icon while the step runs. */
  blink?: boolean
  icon: ReactNode
  /** Details shown when the step is expanded; without it the step can't expand. */
  content?: ReactNode
  footer?: ReactNode
}

/**
 * A run's steps as a vertical timeline: an icon per step on a connecting
 * line, a title that expands the step's details, and its status and meta.
 * Expansion is controlled by the caller.
 */
export function RuntimeTimeline({
  items,
  expandedKeys,
  onExpand,
  line = 'solid',
  compact = false,
}: {
  items: RuntimeTimelineItem[]
  expandedKeys: string[]
  onExpand: (keys: string[], changedKey: string) => void
  line?: 'solid' | 'dashed'
  compact?: boolean
}) {
  return (
    <ol
      className="runtime-timeline"
      data-line={line}
      data-compact={compact || undefined}
    >
      {items.map((item, index) => {
        const open = expandedKeys.includes(item.key)
        const last = index === items.length - 1
        const heading = (
          <TraceLine
            status={
              item.status === 'loading'
                ? 'running'
                : item.status === 'error'
                  ? 'error'
                  : undefined
            }
            className="w-full"
          >
            <TraceTitle className="flex-1">{item.title}</TraceTitle>
          </TraceLine>
        )
        const description = item.description ? (
          <div className="mt-space-2xs">{item.description}</div>
        ) : null
        return (
          <li
            key={item.key}
            className="runtime-timeline-item"
            data-status={item.status}
          >
            <span className="runtime-timeline-rail" aria-hidden="true">
              <TraceIcon
                className="runtime-timeline-icon size-6"
                data-blink={item.blink || undefined}
              >
                {item.icon}
              </TraceIcon>
              {!last && <span className="runtime-timeline-line" />}
            </span>
            <div className="min-w-0 flex-1 pb-[var(--runtime-timeline-gap)]">
              {item.content ? (
                <TraceCollapsible
                  open={open}
                  onOpenChange={(next) =>
                    onExpand(
                      next
                        ? [...expandedKeys, item.key]
                        : expandedKeys.filter((key) => key !== item.key),
                      item.key,
                    )
                  }
                >
                  <TraceCollapsibleTrigger className="w-full focus-ring-inset">
                    {heading}
                  </TraceCollapsibleTrigger>
                  {description}
                  <TraceCollapsibleContent className="ms-0 border-s-0 ps-0">
                    {item.content}
                  </TraceCollapsibleContent>
                </TraceCollapsible>
              ) : (
                <>
                  {heading}
                  {description}
                </>
              )}
              {item.footer ? (
                <div className="pt-space-xs">{item.footer}</div>
              ) : null}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
