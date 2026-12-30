import { useCallback, useState } from 'react'
import { ArrowLeft, ArrowRight, History, Pencil } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { APIError } from '@/api/client'
import {
  compilationAPI,
  type Article,
  type ArtifactItem,
} from '@/api/knowledge-compilation'
import { withTriggerFocus } from '@/components/chat/use-return-focus'
import { PageEmptyState } from '@/components/patterns/page-states'
import { Button } from '@/components/ui/button'
import { compilationKeys } from '@/hooks/use-knowledge-compilation'
import { ArticleTool, DownloadMarkdown } from '../article-tools'
import { Feedback } from '../common'
import { Markdown } from '../markdown'
import { ArticleEditor } from './article-editor'
import {
  SourceList,
  SourceSummary,
  numberSources,
  type NumberedSource,
} from './article-sources'
import { articleBody, linkedPage, pageKey, pageSummary } from './pages'
import { ReadingPage, ReadingPending } from './reading-layout'
import type { PanelControl } from './reading-panel'
import type { ReadingAddress } from './use-reading-address'

interface ArticleReaderProps {
  id: string
  page: ArtifactItem
  /** Keys of the pages there are, which links in the text may lead to. */
  known: ReadonlySet<string>
  previous?: ArtifactItem
  next?: ArtifactItem
  building: boolean
  address: ReadingAddress
  panel: PanelControl
}

export function ArticleReader(props: ArticleReaderProps) {
  const { id, page, address } = props
  const queryKey = compilationKeys.result(
    id,
    'article',
    page.page_type,
    pageKey(page),
  )
  const article = useQuery({
    queryKey,
    queryFn: () => compilationAPI.article(id, page),
    retry: false,
  })
  const [draft, edit] = useState<{ article: Article; text: string } | null>(
    null,
  )
  // Before anything else: a draft outlives the page being removed meanwhile.
  if (draft)
    return (
      <ArticleEditor
        id={id}
        article={article.data ?? draft.article}
        initial={draft.text}
        queryKey={queryKey}
        building={props.building}
        onClose={() => edit(null)}
      />
    )
  if (article.isPending) return <ReadingPending />
  const missing =
    article.data === null ||
    (article.error instanceof APIError && article.error.status === 404)
  if (missing) return <PageGone address={address} />
  const { data } = article
  if (!data)
    return (
      <div className="wiki-notice">
        <Feedback error={article.error} retry={() => void article.refetch()} />
      </div>
    )
  return (
    <Reader
      {...props}
      article={data}
      onEdit={(text) => edit({ article: data, text })}
    />
  )
}

function PageGone({ address }: { address: ReadingAddress }) {
  const { t } = useTranslation()
  return (
    <PageEmptyState
      title={t('knowledge.compilation.pageGone')}
      description={t('knowledge.compilation.pageGoneNote')}
      action={
        <Button asChild variant="outline">
          <Link to={address.to({ page: '' })}>
            {t('knowledge.compilation.toFirstPage')}
          </Link>
        </Button>
      }
    />
  )
}

function Reader({
  id,
  article,
  known,
  previous,
  next,
  address,
  panel: { panel, open },
  onEdit,
}: ArticleReaderProps & {
  article: Article
  onEdit: (content: string) => void
}) {
  const { t } = useTranslation()
  const sources = numberSources(id, article.source_doc_ids)
  const openSource = (source: NumberedSource) =>
    open({ kind: 'source', source, passages: article.source_chunk_ids })
  const about = pageSummary(article)
  const { to } = address
  const linkTo = useCallback(
    (href: string) => {
      const key = linkedPage(href, id)
      return key && known.has(key) ? to({ view: 'wiki', page: key }) : null
    },
    [id, known, to],
  )
  return (
    <ReadingPage
      title={article.title || article.slug}
      tools={
        <>
          {article.can_edit === true && (
            <ArticleTool
              icon={Pencil}
              label={t('common.edit')}
              onClick={() => {
                // Restoring a version starts a draft, so not beside another one.
                if (panel?.kind === 'history') open(null)
                onEdit(article.content_md_rendered)
              }}
            />
          )}
          {article.id && (
            <ArticleTool
              icon={History}
              label={t('knowledge.compilation.versions')}
              aria-expanded={panel?.kind === 'history'}
              onClick={withTriggerFocus(() =>
                open(
                  panel?.kind === 'history'
                    ? null
                    : {
                        kind: 'history',
                        slug: pageKey(article),
                        title: article.title || article.slug,
                        onRestore:
                          article.can_edit === true ? onEdit : undefined,
                      },
                ),
              )}
            />
          )}
          <DownloadMarkdown
            title={article.title}
            content={article.content_md_rendered}
          />
        </>
      }
      summary={
        <>
          {about && <p className="text-fg-muted">{about}</p>}
          <SourceSummary sources={sources} onOpen={openSource} />
        </>
      }
      footer={
        <>
          <SourceList
            sources={sources}
            active={panel?.kind === 'source' ? panel.source.id : undefined}
            onOpen={openSource}
          />
          {(previous || next) && (
            <nav
              aria-label={t('knowledge.compilation.neighbours')}
              className="wiki-neighbours"
            >
              {previous && (
                <Neighbour page={previous} address={address} side="previous" />
              )}
              {next && <Neighbour page={next} address={address} side="next" />}
            </nav>
          )}
        </>
      }
    >
      <Markdown
        text={articleBody(article.title, article.content_md_rendered)}
        linkTo={linkTo}
        className="break-words"
      />
    </ReadingPage>
  )
}

function Neighbour({
  page,
  side,
  address,
}: {
  page: ArtifactItem
  side: 'previous' | 'next'
  address: ReadingAddress
}) {
  const { t } = useTranslation()
  const Icon = side === 'previous' ? ArrowLeft : ArrowRight
  return (
    <Link
      to={address.to({ page: pageKey(page) })}
      rel={side === 'previous' ? 'prev' : 'next'}
      data-side={side}
    >
      <span className="flex items-center gap-space-2xs text-xs text-fg-muted">
        <Icon aria-hidden className="size-icon-xs" />
        {t(
          side === 'previous'
            ? 'knowledge.compilation.previousPage'
            : 'knowledge.compilation.nextPage',
        )}
      </span>
      <span className="truncate font-medium text-fg">
        {page.title || page.slug}
      </span>
    </Link>
  )
}
