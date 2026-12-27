import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

export interface PageTitleCrumb {
  label: ReactNode
  /** Route to the ancestor page. Without it the crumb is plain text. */
  to?: string
}

/** What a page belongs to, before its title: "Handbook / Documents". */
export function TitleCrumbs({
  crumbs,
  compact = false,
}: {
  crumbs: PageTitleCrumb[]
  /** In a narrow bar only the nearest ancestor stays, in half the room. */
  compact?: boolean
}) {
  const { t } = useTranslation()
  if (!crumbs.length) return null
  return (
    <nav
      aria-label={t('common.patterns.breadcrumb')}
      className={cn(
        'flex min-w-0 shrink items-center gap-space-xs text-sm text-fg-muted',
        compact && 'max-md:max-w-1/2',
      )}
    >
      {crumbs.map((crumb, index) => (
        <span
          key={index}
          className={cn(
            'contents',
            compact &&
              index < crumbs.length - 1 &&
              'max-md:hidden @max-3xl/title-bar:hidden',
          )}
        >
          {crumb.to ? (
            <Link
              to={crumb.to}
              title={typeof crumb.label === 'string' ? crumb.label : undefined}
              className="max-w-80 truncate rounded-radius-sm text-fg-muted outline-hidden hover:text-fg focus-visible:ring-2 focus-visible:ring-line-focus"
            >
              {crumb.label}
            </Link>
          ) : (
            <span
              className="max-w-80 truncate"
              title={typeof crumb.label === 'string' ? crumb.label : undefined}
            >
              {crumb.label}
            </span>
          )}
          <span aria-hidden="true" className="text-fg-subtle">
            /
          </span>
        </span>
      ))}
    </nav>
  )
}
