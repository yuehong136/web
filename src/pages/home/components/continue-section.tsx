import { useCallback, useId, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import {
  ResourceLeading,
  ResourceName,
  type ResourceItemProps,
} from '@/components/patterns/resource-parts'
import { useTranslation } from 'react-i18next'
import { getCurrentLanguage } from '@/locales/i18n'
import { formatRelativeTime } from '@/utils/conversation-utils'

/** "Continue working" on the new-chat page: a heading over a short work list. */
export function ContinueSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-space-sm">
      <h2 id={id} className="text-xs font-medium text-fg-muted">
        {title}
      </h2>
      <ul className="divide-y divide-line-subtle border-t border-line-subtle">
        {children}
      </ul>
    </section>
  )
}

/** One action per row. The name is its accessible label and the entire row opens it. */
export function ContinueRow({
  name,
  avatar,
  leading,
  description,
  meta,
  href,
  onOpen,
}: Pick<
  ResourceItemProps,
  'name' | 'avatar' | 'leading' | 'description' | 'meta'
> &
  // Somewhere to go is a link; anything else is a button.
  ({ href: string; onOpen?: never } | { href?: never; onOpen: () => void })) {
  return (
    <li className="relative flex min-w-0 items-center gap-space-base rounded-radius-md px-space-sm py-space-base hover:bg-fill-hover">
      <ResourceLeading
        name={name}
        avatar={avatar}
        leading={leading}
        size="md"
      />
      <div className="min-w-0 flex-1">
        <h3 className="flex text-sm font-medium text-fg">
          <ResourceName
            name={name}
            href={href}
            onOpen={onOpen}
            className="after:absolute after:inset-0 hover:no-underline"
          />
        </h3>
        {description && (
          <p className="truncate text-xs text-fg-subtle">{description}</p>
        )}
      </div>
      {meta && (
        <div className="flex max-w-[40%] min-w-0 flex-wrap justify-end gap-x-space-sm text-xs text-fg-muted tabular-nums">
          {meta}
        </div>
      )}
      <ChevronRight
        aria-hidden
        className="size-icon-sm shrink-0 text-fg-subtle"
      />
    </li>
  )
}

/** Localized "2 hours ago" for server timestamps in seconds or milliseconds. */
export function useRelativeTime() {
  const { t } = useTranslation()
  return useCallback(
    (value: number | string | undefined) =>
      formatRelativeTime(value, {
        locale: getCurrentLanguage(),
        format: (key, count) =>
          t(`desktop.conversations.time.${key}`, { count }),
      }),
    [t],
  )
}
