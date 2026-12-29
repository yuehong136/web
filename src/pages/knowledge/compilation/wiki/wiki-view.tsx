import { GraphSearch, useGraphSearch } from '../graph-search'
import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import { BookOpenText } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router'
import { compilationAPI } from '@/api/knowledge-compilation'
import {
  PageEmptyState,
  PageLoadingState,
} from '@/components/patterns/page-states'
import { Button } from '@/components/ui/button'
import { compilationKeys } from '@/hooks/use-knowledge-compilation'
import { Feedback } from '../common'
import { Representation } from '../representation'
import { ArticleReader } from './article-reader'
import { BuildNotice } from './build-status'
import { groupTopics, pageKey, readPageKey } from './pages'
import { ReadingLayout } from './reading-layout'
import { useReadingPanel } from './reading-panel'
import {
  PageLink,
  SearchField,
  SemanticHits,
  TopicNav,
  useTopicSearch,
} from './topic-nav'
import { useDocumentResults, type Build } from './use-build'
import type { ReadingAddress } from './use-reading-address'

export const useArticles = (id: string) =>
  useQuery({
    queryKey: compilationKeys.result(id, 'articles'),
    queryFn: ({ signal }) => compilationAPI.allArticles(id, signal),
    retry: false,
  })

export function WikiView({
  id,
  articles,
  build,
  address,
}: {
  id: string
  articles: ReturnType<typeof useArticles>
  build: Build
  address: ReadingAddress
}) {
  const { t, i18n } = useTranslation()
  const search = useTopicSearch()
  const [listOpen, setListOpen] = useState(false)
  const items = articles.data
  const topics = useMemo(
    () => groupTopics(items ?? [], i18n.resolvedLanguage),
    [items, i18n.resolvedLanguage],
  )
  const pages = useMemo(() => topics.flatMap(({ pages }) => pages), [topics])
  const known = useMemo(() => new Set(pages.map(pageKey)), [pages])
  const graph = address.view === 'graph'
  const at = address.page
    ? pages.findIndex((page) => pageKey(page) === address.page)
    : 0
  // The first page opens by itself, and then it is in the address like any
  // other: it stays open when the list around it changes.
  const { hash } = useLocation()
  const navigate = useNavigate()
  const first = !graph && !address.page && pages[0] ? pageKey(pages[0]) : ''
  const settle = useEffectEvent(() => {
    if (first)
      void navigate(
        { ...address.to({ page: first }), hash },
        { replace: true, preventScrollReset: true },
      )
  })
  useEffect(() => settle(), [first])
  const page = pages[at] ?? readPageKey(address.page ?? '')
  const current = graph || !page ? undefined : pageKey(page)
  const panel = useReadingPanel(id, current ?? '')
  const notice = <BuildNotice build={build} address={address} />

  if (articles.isPending) return <PageLoadingState />
  if (!items)
    return (
      <div className="wiki-notice">
        <Feedback
          error={articles.error}
          retry={() => void articles.refetch()}
        />
      </div>
    )
  if (!items.length)
    return (
      <>
        {notice}
        <NoPages id={id} build={build} address={address} />
      </>
    )

  const list = (
    <TopicNav
      id={id}
      topics={topics}
      current={current}
      search={search}
      address={address}
      onNavigate={() => setListOpen(false)}
    />
  )
  return (
    <>
      {notice}
      <ReadingLayout
        list={list}
        label={t('knowledge.compilation.topicList')}
        current={
          graph
            ? t('knowledge.compilation.graph')
            : pages[at]?.title || pages[at]?.slug
        }
        open={listOpen}
        onOpenChange={setListOpen}
        inspector={panel.inspector}
      >
        {graph ? (
          <PageGraph id={id} address={address} />
        ) : page ? (
          <ArticleReader
            key={pageKey(page)}
            id={id}
            page={page}
            known={known}
            previous={at > 0 ? pages[at - 1] : undefined}
            next={at >= 0 ? pages[at + 1] : undefined}
            building={build.state === 'running'}
            address={address}
            panel={panel}
          />
        ) : null}
      </ReadingLayout>
    </>
  )
}

/**
 * Without a wiki there can still be structures and summaries of single
 * documents. Nothing lists them, so the search is the way to them.
 */
function NoPages({
  id,
  build,
  address,
}: {
  id: string
  build: Build
  address: ReadingAddress
}) {
  const { t } = useTranslation()
  const search = useTopicSearch()
  const searchable = useDocumentResults(id)
  const text = search.text.trim()
  if (searchable === undefined) return <PageLoadingState />
  if (!searchable) return <EmptyResults build={build} address={address} />
  return (
    <div
      data-scroll-root="wiki-search"
      className="scroll-area flex min-h-0 flex-1 flex-col overflow-y-auto"
    >
      <div className="mx-auto w-full max-w-2xl shrink-0 p-space-sm">
        <SearchField
          search={search}
          label={t('knowledge.compilation.searchDocumentResults')}
        />
        {text && (
          <div className="px-space-sm">
            <SemanticHits
              id={id}
              text={text}
              search={search}
              address={address}
            />
          </div>
        )}
      </div>
      {!search.question && <EmptyResults build={build} address={address} />}
    </div>
  )
}

/** Nothing to read yet: what the pages will be made from, and the way to start. */
export function EmptyResults({
  build,
  address,
}: {
  build: Build
  address: ReadingAddress
}) {
  const { t } = useTranslation()
  const { kind, submit, state, trace } = build
  if (state === 'running') return null
  const idle =
    (state === 'none' || build.noSources) &&
    !trace.isPending &&
    !trace.isError &&
    !build.changes?.isError &&
    !build.changes?.isPending &&
    !(kind === 'wiki' && build.noSources)
  return (
    <PageEmptyState
      icon={<BookOpenText aria-hidden className="size-icon-lg" />}
      title={t(
        kind === 'wiki'
          ? 'knowledge.compilation.emptyWiki'
          : 'knowledge.compilation.emptySkills',
      )}
      description={t(
        kind === 'wiki'
          ? 'knowledge.compilation.wikiNote'
          : 'knowledge.compilation.skillNote',
      )}
      action={
        idle && (
          <div className="flex flex-wrap justify-center gap-space-sm">
            <Button
              type="button"
              loading={submit.isPending}
              onClick={() => submit.mutate('run')}
            >
              {t(
                kind === 'wiki'
                  ? 'knowledge.compilation.runWiki'
                  : 'knowledge.compilation.runSkills',
              )}
            </Button>
            {kind === 'wiki' && (
              <Button asChild variant="outline">
                <Link to={address.to({ view: 'setup' })}>
                  {t('knowledge.compilation.openRules')}
                </Link>
              </Button>
            )}
          </div>
        )
      }
    />
  )
}

function PageGraph({ id, address }: { id: string; address: ReadingAddress }) {
  const { t } = useTranslation()
  const filter = useGraphSearch(id)
  const params = {
    top_n: Number(filter.limit),
    ...(filter.node
      ? { node: filter.node }
      : filter.keywords
        ? { keywords: filter.keywords }
        : {}),
  }
  const graph = useQuery({
    queryKey: [...compilationKeys.result(id, 'graph'), params],
    queryFn: ({ signal }) => compilationAPI.graph(id, params, signal),
    gcTime: 0,
    retry: false,
  })
  return (
    <div className="wiki-scroll scroll-area">
      <div className="mx-auto max-w-5xl space-y-space-base p-space-lg text-sm">
        <h2 className="text-lg font-semibold">
          {t('knowledge.compilation.graph')}
        </h2>
        <GraphSearch filter={filter} wiki />
        {graph.isPending && <output>{t('knowledge.common.loading')}</output>}
        <Feedback error={graph.error} retry={() => void graph.refetch()} />
        {graph.data &&
          (!graph.data.entities.length ? (
            <p className="text-sm text-fg-muted">
              {filter.keywords || filter.node
                ? t('knowledge.compilation.graphNoMatch')
                : t('knowledge.compilation.empty')}
            </p>
          ) : (
            <Representation
              key={JSON.stringify([id, params])}
              graph={graph.data}
              details={({ slug, type, name }) =>
                slug && type ? (
                  <div className="flex min-w-0 flex-wrap items-center gap-space-sm">
                    <PageLink
                      page={{ page_type: type, slug, title: '' }}
                      address={address}
                      label={t('knowledge.compilation.readPage', {
                        title: name,
                      })}
                      className="wiki-read-link"
                    />
                    {filter.node !== pageKey({ page_type: type, slug }) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          filter.focus(pageKey({ page_type: type, slug }), name)
                        }
                      >
                        {t('knowledge.compilation.graphNeighbours')}
                      </Button>
                    )}
                  </div>
                ) : null
              }
            />
          ))}
      </div>
    </div>
  )
}
