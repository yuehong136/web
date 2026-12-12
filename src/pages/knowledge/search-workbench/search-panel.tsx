import { useId } from 'react'
import { Label } from '@/components/ui/label'
import { useTranslation } from 'react-i18next'
import {
  FileSearch,
  Library,
  Loader2,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

interface SearchPanelProps {
  query: string
  submittedQuery?: string
  isSearching: boolean
  searchModeLabel: string
  activeConfigBadges: string[]
  documentNames: string[]
  onClearDocuments: () => void
  onQueryChange: (value: string) => void
  onSearch: () => void
  onOpenConfig: () => void
}

export function SearchPanel({
  query,
  submittedQuery,
  isSearching,
  searchModeLabel,
  activeConfigBadges,
  documentNames,
  onClearDocuments,
  onQueryChange,
  onSearch,
  onOpenConfig,
}: SearchPanelProps) {
  const { t } = useTranslation()
  const inputId = useId()
  const scopeId = useId()
  const canSearch = Boolean(query.trim()) && !isSearching
  const scoped = documentNames.length > 0
  const ScopeIcon = scoped ? FileSearch : Library

  return (
    <section className="flex min-w-0 flex-col gap-space-md border-b border-line-subtle p-space-md @4xl/retrieval:w-[36%] @4xl/retrieval:max-w-[26rem] @4xl/retrieval:shrink-0 @4xl/retrieval:overflow-y-auto @4xl/retrieval:border-r @4xl/retrieval:border-b-0 @4xl/retrieval:p-space-lg">
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <Label htmlFor={inputId} className="text-base font-semibold text-fg">
          {t('knowledge.search.queryLabel')}
        </Label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-haspopup="dialog"
          onClick={onOpenConfig}
        >
          <SlidersHorizontal aria-hidden className="size-icon-sm" />
          {t('knowledge.search.settings')}
        </Button>
      </div>

      <div className="flex flex-col gap-space-sm rounded-radius-xl border border-line bg-surface p-space-sm shadow-elevation-low focus-within:border-line-focus focus-within:ring-1 focus-within:ring-line-focus">
        <div className="flex min-w-0 items-center gap-space-xs rounded-radius-md bg-sunken px-space-sm py-space-xs text-xs text-fg-muted">
          <ScopeIcon aria-hidden className="size-icon-sm shrink-0" />
          <span
            id={scopeId}
            className="max-h-20 min-w-0 flex-1 overflow-y-auto wrap-anywhere"
          >
            {scoped
              ? t('knowledge.search.scope.documents', {
                  count: documentNames.length,
                  names: documentNames.join(', '),
                })
              : t('knowledge.search.scope.allDocuments')}
          </span>
          {scoped && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t('knowledge.search.scope.clearDocuments')}
              title={t('knowledge.search.scope.clearDocuments')}
              onClick={onClearDocuments}
            >
              <X aria-hidden className="size-icon-sm" />
            </Button>
          )}
        </div>
        <Textarea
          id={inputId}
          aria-describedby={scopeId}
          variant="chat"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key !== 'Enter' ||
              event.shiftKey ||
              event.nativeEvent.isComposing ||
              event.keyCode === 229
            )
              return
            event.preventDefault()
            if (canSearch && !event.repeat) onSearch()
          }}
          placeholder={t('knowledge.search.queryPlaceholder')}
          className="h-20 px-space-sm py-space-xs leading-relaxed focus:shadow-none focus:ring-0 @4xl/retrieval:h-36"
        />
        <div className="flex items-center justify-between gap-space-sm">
          <span className="pl-space-sm text-xs text-fg-subtle tabular-nums">
            {t('knowledge.search.chars', { count: query.length })}
          </span>
          <Button type="button" onClick={onSearch} disabled={!canSearch}>
            {isSearching ? (
              <Loader2
                aria-hidden
                className="size-icon-sm animate-spin motion-reduce:animate-none"
              />
            ) : (
              <Search aria-hidden className="size-icon-sm" />
            )}
            {t('knowledge.search.startSearch')}
          </Button>
        </div>
      </div>
      {submittedQuery && submittedQuery !== query.trim() && (
        <p className="text-xs leading-relaxed text-fg-muted">
          {t('knowledge.search.draftNotice')}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-space-xs text-xs text-fg-muted">
        <span className="font-medium text-fg">{searchModeLabel}</span>
        {activeConfigBadges.map((badge) => (
          <span
            key={badge}
            className="rounded-radius-md bg-sunken px-space-sm py-space-xs"
          >
            {badge}
          </span>
        ))}
      </div>
      <p className="hidden text-xs text-fg-subtle @4xl/retrieval:block">
        {t('knowledge.search.searchShortcut')}
      </p>
    </section>
  )
}
