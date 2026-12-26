import { useId, type ReactNode } from 'react'

interface DetailSectionProps {
  title: string
  count?: number
  children: ReactNode
}

/** One titled part of the details panel. */
export function DetailSection({ title, count, children }: DetailSectionProps) {
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className="min-w-0">
      <h3 id={titleId} className="mb-space-xs text-sm font-semibold text-fg">
        {title}
        {!!count && (
          <span className="ml-space-xs text-xs font-normal text-fg-subtle tabular-nums">
            {count.toLocaleString()}
          </span>
        )}
      </h3>
      {children}
    </section>
  )
}
