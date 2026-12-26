import { useActiveCitation } from '@/components/chat/chat-workspace-context'
import { ReferenceMetadataBadges } from '@/components/chat/reference-metadata-badges'
import { SourceTile } from '@/components/chat/source-tile'
import { CHUNK_CONTENT_PURIFY } from '@/components/knowledge/chunk-content'
import { useTranslation } from 'react-i18next'
import { memo, useState, type FC } from 'react'
import { ChevronDown, ChevronUp, PanelRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SafeHtml } from '@/components/ui/safe-html'
import { cn } from '@/lib/utils'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import type { SearchPassage } from '../search-evidence'
import { SearchScoreBars } from './search-score-bars'

interface SearchChunkListProps {
  passages: SearchPassage[]
  /** The answer is known, so what it does not cite can be said. */
  settled: boolean
  isLoading: boolean
  onViewDetail: (chunk: ReferenceChunk) => void
}

// Retrieval hits arrive as <em>/<mark>; render them as highlighter marks.
const HIT_MARKS =
  '[&_:is(em,mark)]:rounded-radius-sm [&_:is(em,mark)]:bg-highlight-bg [&_:is(em,mark)]:px-space-2xs [&_:is(em,mark)]:font-medium [&_:is(em,mark)]:text-highlight-fg [&_:is(em,mark)]:not-italic'

/**
 * One passage: its number in the answer if it is cited there, its file, scores
 * and the matched text. Its rank is not shown: a number here is a citation.
 */
const SearchChunkCard: FC<{
  passage: SearchPassage
  settled: boolean
  onViewDetail: (chunk: ReferenceChunk) => void
}> = ({ passage: { chunk, number, highlight }, settled, onViewDetail }) => {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const open = useActiveCitation() === chunk
  const rawContent = highlight || chunk.content || ''
  const longContent = rawContent.length > 400
  const documentName =
    chunk.document_name || t('searchPage.workspace.mapUntitledDocument')

  return (
    <article
      aria-current={open || undefined}
      className="flex min-w-0 flex-col gap-space-sm rounded-radius-xl border border-line-subtle bg-surface p-space-base wrap-anywhere transition-colors hover:border-line-strong aria-[current=true]:border-line-focus"
    >
      <div className="flex flex-wrap items-start justify-between gap-space-base">
        <div className="flex max-w-full min-w-0 items-center gap-space-sm">
          {number !== undefined && (
            <span className="flex size-7 shrink-0 items-center justify-center rounded-radius-md bg-citation-bg text-xs font-semibold text-citation-fg tabular-nums">
              <span className="sr-only">
                {t('chat.aiWorkspace.sourceNumber', { number })}
              </span>
              <span aria-hidden>{number}</span>
            </span>
          )}
          <SourceTile chunk={chunk} size="sm" />
          <span
            className="min-w-0 truncate text-sm font-medium text-fg"
            title={documentName}
          >
            {documentName}
          </span>
          {settled && number === undefined && (
            <span className="shrink-0 text-xs text-fg-subtle">
              {t('chat.aiWorkspace.notCited')}
            </span>
          )}
        </div>
        <SearchScoreBars chunk={chunk} />
      </div>

      <SafeHtml
        className={
          !expanded && longContent
            ? cn(
                'line-clamp-5 text-sm leading-relaxed text-fg-muted',
                HIT_MARKS,
              )
            : cn('text-sm leading-relaxed text-fg-muted', HIT_MARKS)
        }
        html={rawContent}
        options={CHUNK_CONTENT_PURIFY}
      />

      <ReferenceMetadataBadges metadata={chunk.document_metadata} />
      <div className="flex flex-wrap items-center justify-between gap-space-sm border-t border-line-subtle pt-space-sm">
        {longContent ? (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-space-2xs rounded-radius-sm text-xs text-accent-fg outline-hidden hover:underline focus-visible:ring-2 focus-visible:ring-line-focus"
          >
            {t(
              expanded
                ? 'searchPage.workspace.collapse'
                : 'searchPage.workspace.expand',
            )}
            {expanded ? (
              <ChevronUp className="size-3" aria-hidden="true" />
            ) : (
              <ChevronDown className="size-3" aria-hidden="true" />
            )}
          </button>
        ) : null}
        <Button
          variant="ghost"
          size="sm"
          className="ms-auto shrink-0 text-xs"
          onClick={() => onViewDetail(chunk)}
        >
          <PanelRight className="size-icon-sm" aria-hidden="true" />
          {t('searchPage.workspace.details')}
        </Button>
      </div>
    </article>
  )
}

const SearchChunkList: FC<SearchChunkListProps> = ({
  passages,
  settled,
  isLoading,
  onViewDetail,
}) => {
  const { t } = useTranslation()
  if (isLoading) {
    return (
      <div className="space-y-space-sm" aria-hidden="true">
        {Array.from({ length: 3 }).map((_, index) => (
          <div
            key={index}
            className="flex flex-col gap-space-sm rounded-radius-xl border border-line-subtle bg-surface p-space-base"
          >
            <div className="flex items-center gap-space-sm">
              <div className="size-7 animate-pulse rounded-radius-md bg-sunken motion-reduce:animate-none" />
              <div className="h-4 w-1/3 animate-pulse rounded-radius-md bg-sunken motion-reduce:animate-none" />
            </div>
            <div className="h-3 w-full animate-pulse rounded-radius-md bg-sunken motion-reduce:animate-none" />
            <div className="h-3 w-5/6 animate-pulse rounded-radius-md bg-sunken motion-reduce:animate-none" />
            <div className="h-3 w-3/4 animate-pulse rounded-radius-md bg-sunken motion-reduce:animate-none" />
          </div>
        ))}
      </div>
    )
  }

  if (!passages.length) {
    return (
      <p className="rounded-radius-xl border border-dashed border-line bg-sunken p-space-base text-sm text-fg-muted">
        {t('searchPage.workspace.noResults')}
      </p>
    )
  }

  return (
    <div className="min-w-0 space-y-space-sm">
      {passages.map((passage, index) => (
        <SearchChunkCard
          key={passage.chunk.id || index}
          passage={passage}
          settled={settled}
          onViewDetail={onViewDetail}
        />
      ))}
    </div>
  )
}

export default memo(SearchChunkList)
