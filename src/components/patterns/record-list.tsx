import type { ComponentProps, ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'
import './record-list.css'

export interface RecordFact {
  key: string
  /** The table column it stands for; read out, not shown. */
  label?: string
  value: ReactNode
}

/** What a table row says once its columns no longer fit side by side. */
export interface RecordContent {
  /** First line: what the row is about. */
  title: ReactNode
  /** Accessible name of the row's open button; defaults to the title. */
  label?: string
  /** A picture; what it says has to be in the texts too. */
  leading?: ReactNode
  /** End of the first line. */
  status?: ReactNode
  /** Second line, most telling first: it is cut short where it runs out. */
  facts?: readonly (RecordFact | false | null | undefined)[]
  /** Text that must be readable in full, e.g. why a run failed. */
  note?: ReactNode
}

export interface RecordRowProps extends RecordContent {
  onOpen?: () => void
  /** Unfolds under the row when it is pressed, in place of `onOpen`. */
  detail?: ReactNode
  /** The row shown in an open Inspector. */
  active?: boolean
  selected?: boolean
  /** A checkbox before the row, and controls after it; both stay clickable. */
  checkbox?: ReactNode
  actions?: ReactNode
  tone?: 'default' | 'danger'
}

/**
 * Rows of a wide table on a phone: a list instead of a table squeezed or cut
 * off at the edge. `DataTable` switches by itself through its `record` prop;
 * hand-built tables render this below the same breakpoint (`useIsPhone`).
 */
export function RecordList({
  label,
  framed = false,
  selectAll,
  className,
  children,
  ...props
}: Omit<ComponentProps<'ul'>, 'aria-label'> & {
  label: string
  /** Outlined, for tables that sit inside a page column. */
  framed?: boolean
  selectAll?: {
    label: string
    checked: boolean
    indeterminate?: boolean
    onToggle: () => void
  }
}) {
  return (
    <div
      data-slot="record-list"
      className={cn(
        'min-w-0',
        framed &&
          'record-list-framed overflow-hidden rounded-radius-lg border border-line-subtle',
        className,
      )}
    >
      {selectAll ? (
        <label className="flex min-h-11 items-center gap-space-sm border-b border-line-subtle px-space-md text-xs text-fg-muted">
          <Checkbox
            checked={selectAll.checked}
            indeterminate={selectAll.indeterminate}
            onCheckedChange={selectAll.onToggle}
          />
          {selectAll.label}
        </label>
      ) : null}
      <ul aria-label={label} {...props}>
        {children}
      </ul>
    </div>
  )
}

export function RecordRow({
  title,
  label,
  leading,
  status,
  facts = [],
  note,
  onOpen,
  detail,
  active = false,
  selected = false,
  checkbox,
  actions,
  tone = 'default',
}: RecordRowProps) {
  const shown = facts.filter((fact) => !!fact)
  const openClass =
    'record-open min-w-0 flex-1 truncate text-left text-sm font-medium text-fg outline-hidden'
  const row = {
    'aria-current': active || undefined,
    'data-state': selected ? 'selected' : undefined,
    className: cn(
      'relative flex min-h-14 gap-space-sm border-b border-line-subtle px-space-md py-space-sm transition-colors',
      detail ? 'group/record items-start' : 'items-center',
      (onOpen || detail) && 'hover:bg-fill-hover',
      tone === 'danger' && 'bg-danger-soft',
      (active || selected) && 'bg-accent-soft hover:bg-accent-soft',
    ),
  }
  const content = (
    <>
      {checkbox ? (
        <span className="relative z-10 flex shrink-0">{checkbox}</span>
      ) : null}
      {leading ? (
        <span aria-hidden="true" className="flex shrink-0">
          {leading}
        </span>
      ) : null}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-space-sm">
          {/* Stretched over the row, so the row opens wherever it is tapped. */}
          {detail ? (
            <CollapsibleTrigger aria-label={label} className={openClass}>
              {title}
            </CollapsibleTrigger>
          ) : onOpen ? (
            <button
              type="button"
              aria-label={label}
              onClick={onOpen}
              className={openClass}
            >
              {title}
            </button>
          ) : (
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">
              {title}
            </span>
          )}
          {status ? <span className="flex shrink-0">{status}</span> : null}
        </div>
        {shown.length ? (
          <p className="mt-space-2xs truncate text-xs text-fg-subtle tabular-nums">
            {shown.map((fact, index) => (
              <span key={fact.key}>
                {index > 0 ? <span aria-hidden="true"> · </span> : null}
                {fact.label ? (
                  <span className="sr-only">{fact.label} </span>
                ) : null}
                {fact.value}
              </span>
            ))}
          </p>
        ) : null}
        {note ? (
          <p className="mt-space-2xs text-xs wrap-anywhere text-fg-muted">
            {note}
          </p>
        ) : null}
        {detail ? (
          <div className="record-detail relative z-10">
            <CollapsibleContent className="pt-space-sm">
              {detail}
            </CollapsibleContent>
          </div>
        ) : null}
      </div>
      {actions ? (
        <span className="relative z-10 flex shrink-0 items-center">
          {actions}
        </span>
      ) : onOpen || detail ? (
        <ChevronRight
          className={cn(
            'size-icon-sm shrink-0 text-fg-subtle',
            detail &&
              'mt-space-2xs transition-transform group-data-open/record:rotate-90',
          )}
          aria-hidden="true"
        />
      ) : null}
    </>
  )
  return detail ? (
    <Collapsible render={<li {...row} />}>{content}</Collapsible>
  ) : (
    <li {...row}>{content}</li>
  )
}
