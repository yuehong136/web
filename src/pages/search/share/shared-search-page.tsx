import { useId, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Check, RefreshCw, Search } from 'lucide-react'
import { searchAPI } from '@/api/search'
import { searchKeys } from '@/hooks/use-search-request'
import { Button } from '@/components/ui/button'
import {
  PageLoadingState,
  PageErrorState,
} from '@/components/patterns/page-states'

export function SharedSearchPage() {
  const { t } = useTranslation()
  const { hash } = useLocation()
  const visit = useId()
  // Never key the query cache with a credential. Even a new link to the same
  // app has to prove access before any of the previous details can render.
  const [entry, setEntry] = useState({ hash, generation: 0 })
  const generation =
    entry.hash === hash ? entry.generation : entry.generation + 1
  if (entry.hash !== hash) setEntry({ hash, generation })
  const params = new URLSearchParams(hash.slice(1))
  const id = params.get('shared_id')?.trim() ?? ''
  const beta = params.get('auth')?.trim() ?? ''
  const valid = Boolean(
    id &&
    beta &&
    params.getAll('auth').length === 1 &&
    params.getAll('shared_id').length === 1,
  )
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: searchKeys.shared(id, visit, generation),
    queryFn: ({ signal }) => searchAPI.sharedDetail(id, beta, signal),
    enabled: valid,
    gcTime: 0,
    staleTime: 0,
    retry: false,
    refetchOnWindowFocus: true,
    refetchInterval: 30000,
  })
  if (!valid || isError)
    return (
      <PageErrorState
        title={t('searchPage.sharing.unavailable')}
        description={t('searchPage.sharing.requestNew')}
        onRetry={valid ? () => void refetch() : undefined}
      />
    )
  if (!data)
    return <PageLoadingState title={t('common.loading')} description={null} />

  const features = [
    ['summary', t('searchPage.settings.summary')],
    ['related_search', t('searchPage.settings.relatedQuestions')],
    ['use_kg', t('searchPage.settings.knowledgeGraph')],
    ['query_mindmap', t('searchPage.settings.mindmap')],
    ['web_search', t('searchPage.sharing.web')],
  ] as const

  return (
    <main className="h-dvh overflow-y-auto bg-surface px-space-base py-space-xl text-fg">
      <article className="mx-auto max-w-xl space-y-space-lg rounded-radius-xl border border-line p-space-lg">
        <div className="flex items-center justify-between gap-space-sm">
          <span className="flex items-center gap-space-xs text-sm text-fg-muted">
            <Search className="size-icon-sm" aria-hidden="true" />
            {t('searchPage.sharing.readOnly')}
          </span>
          <Button
            size="sm"
            variant="ghost"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            <RefreshCw aria-hidden="true" className="size-icon-sm" />
            {t('common.refresh')}
          </Button>
        </div>
        <h1 className="text-2xl font-semibold break-words">{data.name}</h1>
        {data.description && (
          <p className="text-sm leading-relaxed break-words whitespace-pre-wrap text-fg-muted">
            {data.description}
          </p>
        )}
        <ul className="flex flex-wrap gap-space-sm">
          {features.map(
            ([key, label]) =>
              data.search_config[key] === true && (
                <li
                  key={key}
                  className="flex items-center gap-space-xs rounded-radius-md border border-line px-space-sm py-space-xs text-sm"
                >
                  <Check className="size-icon-sm" aria-hidden="true" />
                  {label}
                </li>
              ),
          )}
        </ul>
      </article>
    </main>
  )
}
