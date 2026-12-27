import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'

/**
 * A part of a record that waits behind its name. It stays mounted while
 * folded: what was typed there, and the state it follows, are kept.
 */
export function MemoryDisclosure({
  title,
  plain = false,
  children,
}: {
  title: ReactNode
  /** Without the rule above it, inside a card. */
  plain?: boolean
  children: ReactNode
}) {
  return (
    <Collapsible className={plain ? undefined : 'border-t border-line-subtle'}>
      <CollapsibleTrigger className="group flex w-full cursor-pointer items-center gap-space-xs rounded-radius-sm py-space-sm text-left text-sm font-medium text-fg-muted transition-colors duration-(--motion-fast) hover:text-fg focus-visible:outline-2 focus-visible:outline-line-focus data-panel-open:text-fg">
        <ChevronRight
          aria-hidden="true"
          className="size-icon-sm shrink-0 transition-transform duration-(--motion-panel) ease-(--ease-out) group-data-panel-open:rotate-90"
        />
        {title}
      </CollapsibleTrigger>
      <CollapsibleContent
        keepMounted
        className="space-y-space-base pt-space-xs pb-space-base"
      >
        {children}
      </CollapsibleContent>
    </Collapsible>
  )
}
