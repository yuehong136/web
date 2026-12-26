import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { MethodBadge } from '@/components/ui/method-badge'
import { cn } from '@/lib/utils'
import { endpointAnchor, type EndpointGroup } from './api-schema'

interface ApiDocsTocProps {
  groups: EndpointGroup[]
  query: string
  onQueryChange: (query: string) => void
  activeId: string | null
  tagLabel: (tag: string) => string
}

/** In-page table of contents: one link per endpoint, grouped by tag. */
export function ApiDocsToc({
  groups,
  query,
  onQueryChange,
  activeId,
  tagLabel,
}: ApiDocsTocProps) {
  const { t } = useTranslation()
  const nav = useRef<HTMLElement>(null)
  // The list follows the document, so the entry being read is always in it.
  useEffect(() => {
    if (activeId)
      nav.current
        ?.querySelector('[aria-current="location"]')
        ?.scrollIntoView?.({ block: 'nearest' })
  }, [activeId])
  return (
    <nav
      ref={nav}
      aria-label={t('settings.apiDocs.toc')}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="p-space-sm">
        <Input
          type="search"
          inputSize="sm"
          leftIcon={<Search className="size-icon-sm" aria-hidden="true" />}
          aria-label={t('settings.apiDocs.search')}
          placeholder={t('settings.apiDocs.search')}
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        />
      </div>
      <div className="scroll-area flex min-h-0 flex-col gap-space-sm overflow-y-auto px-space-sm pb-space-sm">
        {groups.length === 0 ? (
          <p className="px-space-xs text-sm text-fg-subtle">
            {t('settings.apiDocs.noMatches')}
          </p>
        ) : (
          groups.map((group) => (
            <div key={group.tag} className="flex flex-col gap-space-2xs">
              <p className="px-space-xs pt-space-xs text-xs font-medium text-fg-subtle">
                {tagLabel(group.tag)}
              </p>
              <ul className="flex flex-col">
                {group.endpoints.map((endpoint) => {
                  const anchor = endpointAnchor(endpoint)
                  const active = anchor === activeId
                  return (
                    <li key={endpoint.id}>
                      <Link
                        to={{ hash: anchor }}
                        aria-current={active ? 'location' : undefined}
                        className={cn(
                          'flex min-h-[var(--control-height-sm)] items-center gap-space-xs rounded-radius-sm px-space-xs text-sm text-fg-muted outline-hidden hover:bg-fill-hover hover:text-fg focus-visible:ring-2 focus-visible:ring-line-focus',
                          active && 'bg-accent-soft font-medium text-fg',
                        )}
                      >
                        <MethodBadge
                          method={endpoint.method}
                          size="sm"
                          className="w-14"
                        />
                        <span className="min-w-0 truncate">
                          {endpoint.summary}
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))
        )}
      </div>
    </nav>
  )
}
