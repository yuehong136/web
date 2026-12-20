import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ROUTES } from '@/constants'
import {
  compilationAPI,
  type CompilationHit,
} from '@/api/knowledge-compilation'
import { compilationKeys } from '@/hooks/use-knowledge-compilation'
import { Feedback } from './common'
import { Article } from './results'

function Hit({ id, hit }: { id: string; hit: CompilationHit }) {
  const { t } = useTranslation()
  const [open, toggle] = useState(false)
  const essence = hit.compile_kwd === 'essence'
  const wiki = !essence && hit.slug_kwd && hit.page_type_kwd
  const source =
    hit.doc_id && hit.doc_id !== id && !['.', '..'].includes(hit.doc_id)
  return (
    <li className="min-w-0 space-y-space-xs border-b border-line py-space-sm break-words">
      <div className="flex flex-wrap items-center justify-between gap-space-xs">
        {wiki ? (
          <button
            type="button"
            className="cursor-pointer rounded-radius-md text-left text-accent-fg focus-ring hover:underline"
            aria-expanded={open}
            onClick={() => toggle(!open)}
          >
            {hit.title || hit.slug_kwd}
          </button>
        ) : (
          <strong>{hit.title || hit.compile_kwd}</strong>
        )}
        <span className="text-xs text-fg-muted">
          {t('knowledge.compilation.similarity')} {hit.score.toFixed(3)}
        </span>
      </div>
      {essence ? (
        <details>
          <summary className="cursor-pointer text-accent-fg focus-ring">
            {t('knowledge.compilation.essence')}
          </summary>
          <p className="break-words whitespace-pre-wrap">{hit.content}</p>
        </details>
      ) : (
        <p className="line-clamp-3 text-fg-muted">{hit.content}</p>
      )}
      {source && (
        <Link
          className="text-accent-fg hover:underline"
          to={
            ROUTES.KNOWLEDGE +
            '/' +
            encodeURIComponent(id) +
            '/documents/' +
            encodeURIComponent(hit.doc_id) +
            '/chunks'
          }
        >
          {t('knowledge.compilation.sourceDocument')}
        </Link>
      )}
      {wiki && open && (
        <Article
          id={id}
          page={{
            page_type: hit.page_type_kwd,
            slug: hit.slug_kwd,
            title: hit.title,
          }}
        />
      )}
    </li>
  )
}
export function CompilationSearch({ id }: { id: string }) {
  const { t } = useTranslation()
  const [draft, edit] = useState('')
  const [query, search] = useState('')
  const results = useQuery({
    queryKey: compilationKeys.result(id, 'search', query),
    queryFn: ({ signal }) => compilationAPI.search(id, query, 10, signal),
    enabled: !!query,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  })
  return (
    <section
      aria-label={t('knowledge.compilation.query')}
      className="space-y-space-sm"
    >
      <form
        className="flex items-center gap-space-sm"
        onSubmit={(event) => {
          event.preventDefault()
          const text = draft.trim()
          if (!text) return
          if (query === text) void results.refetch()
          else search(text)
        }}
      >
        <div className="min-w-0 flex-1">
          <Input
            type="search"
            aria-label={t('knowledge.compilation.query')}
            placeholder={t('knowledge.compilation.query')}
            value={draft}
            onChange={(event) => {
              edit(event.target.value)
              if (event.target.value.trim() !== query) search('')
            }}
          />
        </div>
        <Button type="submit" disabled={!draft.trim() || results.isFetching}>
          {t('common.search')}
        </Button>
      </form>
      {query && (
        <>
          {results.isPending && (
            <output>{t('knowledge.common.loading')}</output>
          )}
          <Feedback
            error={results.error}
            retry={() => void results.refetch()}
          />
          {results.data?.items.length === 0 && (
            <output>{t('knowledge.compilation.noMatches')}</output>
          )}
          <ul>
            {results.data?.items.map((hit) => (
              <Hit key={hit.id} id={id} hit={hit} />
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
