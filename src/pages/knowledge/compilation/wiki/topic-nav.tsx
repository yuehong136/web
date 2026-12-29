import { useEffect, useId, useRef, useState } from 'react'
import { ArrowUpRight, Network, Search, Sparkles, X } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import {
  compilationAPI,
  type ArtifactItem,
  type CompilationHit,
} from '@/api/knowledge-compilation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { ROUTES } from '@/constants'
import { compilationKeys } from '@/hooks/use-knowledge-compilation'
import { cn } from '@/lib/utils'
import { Feedback } from '../common'
import { Markdown } from '../markdown'
import '@/styles/typography.css'
import {
  articleBody,
  filterTopics,
  isSinglePage,
  pageKey,
  plain,
  readHit,
  readPageKey,
  type Topic,
} from './pages'
import type { ReadingAddress } from './use-reading-address'

/** What is typed above the list, and the question asked of the text itself. */
export function useTopicSearch() {
  const [text, setText] = useState('')
  const [question, ask] = useState('')
  return {
    text,
    question,
    edit: (value: string) => {
      setText(value)
      if (value.trim() !== question) ask('')
    },
    ask: () => ask(text.trim()),
  }
}

interface TopicNavProps {
  id: string
  topics: Topic[]
  current?: string
  search: ReturnType<typeof useTopicSearch>
  address: ReadingAddress
  /** Called when a page is chosen, e.g. to close the sheet that holds the list. */
  onNavigate?: () => void
}

/**
 * The table of contents. Typing narrows it at once; Enter, or the row under
 * it, searches the text of the pages by meaning.
 */
export function TopicNav({
  id,
  topics,
  current,
  search,
  address,
  onNavigate,
}: TopicNavProps) {
  const { t } = useTranslation()
  const query = search.text.trim()
  const found = filterTopics(topics, query)
  const list = useRef<HTMLElement>(null)
  // A page may be reached from elsewhere: a long list goes along to it.
  useEffect(() => {
    list.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ block: 'nearest' })
  }, [current])
  return (
    <div className="flex h-full min-h-0 flex-col">
      <SearchField
        search={search}
        label={t('knowledge.compilation.searchPages')}
      />
      <nav
        ref={list}
        aria-label={t('knowledge.compilation.topicList')}
        data-scroll-root="wiki-topics"
        className="scroll-area min-h-0 flex-1 overflow-y-auto px-space-sm pb-space-md"
      >
        {query && (
          <SemanticHits
            id={id}
            text={query}
            search={search}
            address={address}
            current={current}
            onNavigate={onNavigate}
          />
        )}
        {found.map((topic) => (
          <TopicPages
            key={topic.name}
            topic={topic}
            current={current}
            address={address}
            onNavigate={onNavigate}
          />
        ))}
        {!found.length && !search.question && (
          <p className="px-space-sm py-space-xs text-sm text-fg-muted">
            {t('knowledge.compilation.noTitleMatch')}
          </p>
        )}
      </nav>
      <div className="shrink-0 border-t border-line-subtle p-space-sm">
        <Link
          to={address.to({ view: 'graph', page: '' })}
          onClick={onNavigate}
          aria-current={address.view === 'graph' ? 'page' : undefined}
          className="wiki-entry"
        >
          <Network aria-hidden className="size-icon-sm shrink-0" />
          {t('knowledge.compilation.graph')}
        </Link>
      </div>
    </div>
  )
}

/** Enter asks the text itself, Escape empties the field. */
export function SearchField({
  search,
  label,
}: Pick<TopicNavProps, 'search'> & { label: string }) {
  const { t } = useTranslation()
  return (
    <form
      role="search"
      className="shrink-0 p-space-sm"
      onSubmit={(event) => {
        event.preventDefault()
        if (search.text.trim()) search.ask()
      }}
    >
      <div className="relative">
        <Input
          type="search"
          enterKeyHint="search"
          aria-label={label}
          placeholder={label}
          value={search.text}
          onChange={(event) => search.edit(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || !search.text) return
            event.preventDefault()
            event.stopPropagation()
            search.edit('')
          }}
          className="wiki-search"
        />
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-space-sm size-icon-sm -translate-y-1/2 text-fg-subtle"
        />
        {search.text && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('common.clear')}
            className="absolute top-1/2 right-space-2xs -translate-y-1/2"
            onClick={(event) => {
              search.edit('')
              event.currentTarget.parentElement?.querySelector('input')?.focus()
            }}
          >
            <X aria-hidden className="size-icon-sm" />
          </Button>
        )}
      </div>
    </form>
  )
}

function TopicPages({
  topic,
  current,
  address,
  onNavigate,
}: {
  topic: Topic
  current?: string
  address: ReadingAddress
  onNavigate?: () => void
}) {
  const heading = useId()
  const pages = topic.pages.map((page) => {
    const key = pageKey(page)
    return (
      <li key={key}>
        <PageLink
          page={page}
          current={key === current}
          address={address}
          onNavigate={onNavigate}
        />
      </li>
    )
  })
  if (isSinglePage(topic)) return <ul>{pages}</ul>
  return (
    <section aria-labelledby={heading} className="wiki-topic">
      <h3 id={heading} title={topic.name}>
        {topic.name}
      </h3>
      <ul>{pages}</ul>
    </section>
  )
}

export function PageLink({
  page,
  current = false,
  address,
  label = page.title || page.slug,
  onNavigate,
  className,
}: {
  page: ArtifactItem
  current?: boolean
  address: ReadingAddress
  label?: string
  onNavigate?: () => void
  className?: string
}) {
  return (
    <Link
      to={address.to({ view: 'wiki', page: pageKey(page) })}
      aria-current={current ? 'page' : undefined}
      title={page.summary || undefined}
      onClick={onNavigate}
      className={cn('wiki-entry', className)}
    >
      <span className="min-w-0 truncate">{label}</span>
    </Link>
  )
}

/** The row that asked goes with the question: reading goes on at the answer. */
const takeLostFocus = (section: HTMLElement | null) => {
  if (document.activeElement === document.body)
    section?.focus({ preventScroll: true })
}

/** What the text of the results says about the question, once it is asked. */
export function SemanticHits({
  id,
  text,
  search,
  current,
  address,
  onNavigate,
}: Omit<TopicNavProps, 'topics'> & { text: string }) {
  const { t } = useTranslation()
  const { question } = search
  const results = useQuery({
    queryKey: compilationKeys.result(id, 'search', question),
    queryFn: ({ signal }) => compilationAPI.search(id, question, 10, signal),
    enabled: !!question,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  })
  if (!question)
    return (
      <button type="button" className="wiki-entry" onClick={search.ask}>
        <Sparkles aria-hidden className="size-icon-sm shrink-0" />
        <span className="min-w-0 truncate">
          {t('knowledge.compilation.searchText', { text })}
        </span>
      </button>
    )
  return (
    <section
      ref={takeLostFocus}
      tabIndex={-1}
      aria-label={t('knowledge.compilation.textMatches')}
      className="wiki-topic outline-hidden"
    >
      <h3>{t('knowledge.compilation.textMatches')}</h3>
      {results.isPending && (
        <output className="block px-space-sm py-space-xs">
          <span className="sr-only">{t('knowledge.common.loading')}</span>
          <Skeleton lines={3} />
        </output>
      )}
      <div className="px-space-sm">
        <Feedback error={results.error} retry={() => void results.refetch()} />
      </div>
      {results.data?.items.length === 0 && (
        <output className="block px-space-sm py-space-xs text-sm text-fg-muted">
          {t('knowledge.compilation.noMatches')}
        </output>
      )}
      <ul className="space-y-space-2xs">
        {results.data?.items.map((hit) => (
          <li key={hit.id}>
            <Hit
              id={id}
              hit={hit}
              current={current}
              address={address}
              onNavigate={onNavigate}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}

function Hit({
  id,
  hit,
  current,
  address,
  onNavigate,
}: {
  id: string
  hit: CompilationHit
  current?: string
  address: ReadingAddress
  onNavigate?: () => void
}) {
  const { t } = useTranslation()
  const [open, toggle] = useState(false)
  const { title, content } = readHit(hit)
  const body = (
    <>
      <span
        className={cn(
          'block font-medium text-fg',
          open ? 'break-words' : 'truncate',
        )}
      >
        {title ||
          t(
            hit.compile_kwd === 'dataset_nav'
              ? 'knowledge.compilation.documentSummary'
              : 'knowledge.compilation.untitledMatch',
          )}
      </span>
      {!open && (
        <span className="line-clamp-2 text-xs break-words">
          {plain(content) || content}
        </span>
      )}
    </>
  )
  const key =
    hit.compile_kwd !== 'essence' &&
    hit.slug_kwd &&
    hit.page_type_kwd &&
    readPageKey(hit.slug_kwd)?.page_type === hit.page_type_kwd
      ? hit.slug_kwd
      : ''
  if (key)
    return (
      <Link
        to={address.to({ view: 'wiki', page: key })}
        aria-current={key === current ? 'page' : undefined}
        onClick={onNavigate}
        className="wiki-entry wiki-hit"
      >
        <span className="min-w-0">{body}</span>
      </Link>
    )
  const source =
    hit.doc_id && hit.doc_id !== id && !['.', '..'].includes(hit.doc_id)
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => toggle(!open)}
        className="wiki-entry wiki-hit"
      >
        <span className="min-w-0">{body}</span>
      </button>
      {open && (
        <div className="markdown-content prose wiki-text px-space-sm pb-space-xs text-sm">
          <Markdown
            text={articleBody(title, content)}
            className="break-words"
          />
        </div>
      )}
      {source && (
        <Link
          to={`${ROUTES.KNOWLEDGE}/${encodeURIComponent(id)}/documents/${encodeURIComponent(hit.doc_id)}/chunks`}
          className="wiki-entry text-xs"
        >
          <ArrowUpRight aria-hidden className="size-icon-xs shrink-0" />
          {t('knowledge.compilation.sourceDocument')}
        </Link>
      )}
    </>
  )
}
