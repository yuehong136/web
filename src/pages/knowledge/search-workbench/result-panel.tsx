import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { Search } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

import {
  PageEmptyState,
  PageErrorState,
  PageLoadingState,
} from '@/components/patterns/page-states'
import { DocFilterPanel } from './doc-filter-panel'
import { RetrievalResultCard } from './result-card'
import { SearchScopeSummary } from './search-scope-summary'
import type { SearchError } from './hooks/use-search-execution'

import { PAGE_SIZE_OPTIONS } from './constants'
import type {
  RetrievalDocAgg,
  RetrievalDocOption,
  RetrievalResultView,
  SearchRequestScope,
} from './types'
import { hasUnavailableScore } from './utils'

interface ResultPanelProps {
  kbId?: string
  hasSearched: boolean
  searchError?: SearchError
  requestScope?: SearchRequestScope
  docOptions: RetrievalDocOption[]
  onRetry: () => void
  onOpenConfig: () => void
  isSearching: boolean
  results: RetrievalResultView[]
  totalResults: number
  docAggs: RetrievalDocAgg[]
  selectedDocIds: string[]
  showDocFilter: boolean
  highlight: boolean
  pageSize: number
  onToggleDocFilter: () => void
  onDocFilter: (docId: string, checked: boolean) => void
  onClearDocFilter: () => void
  onSelectAllDocs: () => void
  onOpenResultPreview: (result: RetrievalResultView) => void
  onPageSizeChange: (size: number) => void
}

export const ResultPanel: React.FC<ResultPanelProps> = ({
  kbId,
  hasSearched,
  searchError,
  requestScope,
  docOptions,
  onRetry,
  onOpenConfig,
  isSearching,
  results,
  totalResults,
  docAggs,
  selectedDocIds,
  showDocFilter,
  highlight,
  pageSize,
  onToggleDocFilter,
  onDocFilter,
  onClearDocFilter,
  onSelectAllDocs,
  onOpenResultPreview,
  onPageSizeChange,
}) => {
  const { t } = useTranslation()

  return (
    <section
      data-scroll-root="retrieval-results"
      className="scroll-area flex min-w-0 flex-1 flex-col p-space-md @4xl/retrieval:overflow-y-auto @4xl/retrieval:p-space-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <div className="flex min-w-0 flex-wrap items-center gap-space-sm">
          <h2 className="text-base font-semibold text-fg">
            {t('knowledge.search.resultsTitle')}
          </h2>
          {hasSearched && !isSearching && !searchError && (
            <output className="text-xs text-fg-muted tabular-nums">
              {t('knowledge.search.candidateTotal', { count: totalResults })}
              {docAggs.length > 0 && (
                <>
                  {' '}
                  ·{' '}
                  {t('knowledge.search.sourceCount', { count: docAggs.length })}
                </>
              )}
            </output>
          )}
        </div>
        <div className="flex items-center gap-space-sm">
          <span className="text-sm text-fg-muted">
            {t('knowledge.search.topResults')}
          </span>
          <Select
            value={String(pageSize)}
            onValueChange={(value) => onPageSizeChange(Number(value))}
            disabled={isSearching}
          >
            <SelectTrigger
              aria-label={t('knowledge.search.topResults')}
              className="w-24"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[...new Set([...PAGE_SIZE_OPTIONS, pageSize])]
                .sort((a, b) => a - b)
                .map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {size}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {requestScope && (
        <>
          <p className="mt-space-sm max-h-20 overflow-y-auto text-sm wrap-anywhere text-fg">
            {t('knowledge.search.querySummary', {
              query: requestScope.question,
            })}
          </p>
          <SearchScopeSummary scope={requestScope} docOptions={docOptions} />
          <DocFilterPanel
            options={docOptions}
            selectedDocIds={selectedDocIds}
            open={showDocFilter}
            onToggle={onToggleDocFilter}
            onDocFilter={onDocFilter}
            onClear={onClearDocFilter}
            onSelectAll={onSelectAllDocs}
          />
        </>
      )}

      <div className="mt-space-md flex-1">
        {isSearching ? (
          <PageLoadingState
            title={t('knowledge.search.searching')}
            description={t('knowledge.search.searchingDescription')}
            aria-live="polite"
          />
        ) : searchError ? (
          <PageErrorState
            title={t('knowledge.search.errors.title')}
            description={t(`knowledge.search.errors.${searchError}`)}
            onRetry={onRetry}
            retryLabel={t('knowledge.search.errors.retry')}
            action={
              searchError === 'graphScope' ? (
                <Button variant="outline" onClick={onOpenConfig}>
                  {t('knowledge.search.errors.reviewConfig')}
                </Button>
              ) : undefined
            }
            role="alert"
          />
        ) : !hasSearched ? (
          <PageEmptyState
            title={t('knowledge.search.startTitle')}
            description={t('knowledge.search.startDescription')}
            icon={<Search className="size-icon-lg" />}
          />
        ) : results.length === 0 ? (
          <PageEmptyState
            title={t('knowledge.search.noResultsTitle')}
            description={t('knowledge.search.noResultsDescription')}
            icon={<Search className="size-icon-lg" />}
            action={
              <Button
                type="button"
                variant="outline"
                onClick={onOpenConfig}
                aria-haspopup="dialog"
              >
                {t('knowledge.search.errors.reviewConfig')}
              </Button>
            }
            aria-live="polite"
          />
        ) : (
          <div className="space-y-space-base">
            {results.some(hasUnavailableScore) && (
              <p className="text-xs text-fg-muted">
                {t('knowledge.search.scoreUnavailableNote')}
              </p>
            )}
            {results.map((result, index) => (
              <RetrievalResultCard
                key={result.id}
                kbId={kbId}
                result={result}
                order={index + 1}
                highlight={highlight}
                onOpen={() => onOpenResultPreview(result)}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
