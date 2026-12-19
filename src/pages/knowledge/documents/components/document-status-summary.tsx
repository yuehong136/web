import { useTranslation } from 'react-i18next'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { TaskStatus, TaskStatusConfig } from '../constants'
import { StatusDot } from '../document-status-cell'
import type { FilterType } from '../types'

const ORDER: string[] = [
  TaskStatus.DONE,
  TaskStatus.RUNNING,
  TaskStatus.FAIL,
  TaskStatus.UNSTART,
  TaskStatus.CANCEL,
]

function priority({ id }: FilterType) {
  const index = ORDER.indexOf(String(id))
  return index < 0 ? ORDER.length : index
}

/** Facet counts cover all documents matching the current search. Unknown statuses and the server's
 * missing-metadata filter stay selectable alongside ordinary parse states. */
export function DocumentStatusSummary({
  options,
  selected,
  onChange,
}: {
  options: FilterType[]
  selected: string[]
  onChange: (statuses: string[]) => void
}) {
  const { t } = useTranslation()
  const items = options
    .filter(
      ({ count, id }) =>
        count === undefined || count > 0 || selected.includes(String(id)),
    )
    .sort((a, b) => priority(a) - priority(b))
  if (!items.length) return null
  return (
    <ul
      data-slot="document-status-summary"
      aria-label={t('knowledge.documents.statusSummary.label')}
      className="flex min-w-0 flex-wrap items-center gap-space-xs"
    >
      {items.map(({ id, label, count }) => {
        const status = String(id)
        const active = selected.includes(status)
        return (
          <li key={status}>
            <button
              type="button"
              aria-pressed={active}
              onClick={() =>
                onChange(
                  active
                    ? selected.filter((value) => value !== status)
                    : [...selected, status],
                )
              }
              className={cn(
                'inline-flex min-h-[var(--control-height-sm)] items-center gap-space-xs rounded-radius-full border px-space-sm text-xs font-medium tabular-nums outline-hidden focus-visible:ring-2 focus-visible:ring-line-focus',
                active
                  ? 'border-line-focus bg-accent-soft text-accent-fg'
                  : 'border-line-subtle text-fg-muted hover:bg-fill-hover hover:text-fg',
              )}
            >
              {active ? (
                <Check className="size-icon-xs" aria-hidden />
              ) : Object.hasOwn(TaskStatusConfig, status) ? (
                <StatusDot status={status as TaskStatus} />
              ) : null}
              {count === undefined
                ? label
                : t('knowledge.documents.statusSummary.item', {
                    count,
                    status: label,
                  })}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
