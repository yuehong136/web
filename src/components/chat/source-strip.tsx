import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BookOpen, ChevronRight } from 'lucide-react'
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceLine,
  TraceTitle,
  TraceIcon,
  TraceDescription,
} from '@/components/ui/trace'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import {
  formatRetrievalScore,
  readRetrievalScore,
} from '@/lib/knowledge/retrieval-score'
import { cn } from '@/lib/utils'
import { getSourceTitle } from './citation-utils'
import { useSourceWords } from './citation-place'
import { toPlainText, truncateText } from './reference-meta'
import { SourceTile } from './source-tile'
import { useActiveCitation } from './chat-workspace-context'
import { withTriggerFocus } from './use-return-focus'

const QUICK_SOURCES = 2
const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus'

export interface SourceStripProps {
  /** Every chunk retrieved for this answer. */
  references: ReferenceChunk[]
  /** Chunks the answer cites, in citation order. */
  cited: ReferenceChunk[]
  /** What "show all" lists, when that is more than `references`. */
  found?: number
  onOpen: (chunk: ReferenceChunk) => void
  onShowAll: () => void
}

/**
 * The first two cited passages open directly. The disclosure expands to the
 * full list, and the retrieval count opens all chunks, including uncited ones.
 */
export function SourceStrip({
  references,
  cited,
  found = references.length,
  onOpen,
  onShowAll,
}: SourceStripProps) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const selected = useActiveCitation()
  const words = useSourceWords()
  const locale = i18n.resolvedLanguage ?? i18n.language
  if (!references.length) return null
  // A retrieval hit is not evidence that the answer actually cited it.
  if (!cited.length) {
    const label = t('chat.thread.retrieved', { count: found })
    return (
      <section aria-label={label} data-source-strip className="min-w-0">
        <button
          type="button"
          data-retrieval-summary
          onClick={withTriggerFocus(onShowAll)}
          className={cn(
            'inline-flex min-h-[var(--control-height-sm)] max-w-full items-center gap-space-xs rounded-radius-md px-space-sm text-start text-xs text-fg-muted hover:bg-fill-hover hover:text-fg',
            FOCUS,
          )}
        >
          <BookOpen aria-hidden="true" className="size-icon-xs shrink-0" />
          <span>
            {label} · {t('chat.aiWorkspace.notCited')}
          </span>
          <ChevronRight aria-hidden="true" className="size-icon-xs shrink-0" />
        </button>
      </section>
    )
  }
  const sourcesLabel = t('chat.thread.sources', { count: cited.length })
  return (
    <section aria-label={sourcesLabel} data-source-strip className="min-w-0">
      <Trace>
        <TraceCollapsible open={open} onOpenChange={setOpen}>
          <div className="flex min-w-0 flex-wrap items-center gap-space-xs">
            <div className="flex max-w-full min-w-0 items-center gap-space-xs">
              <TraceCollapsibleTrigger
                data-source-toggle
                className="h-[var(--control-height-sm)] shrink-0 px-space-sm hover:bg-fill-hover"
              >
                <TraceLine className="gap-space-xs text-xs">
                  <TraceIcon>
                    <BookOpen className="size-icon-xs" />
                  </TraceIcon>
                  <TraceTitle>{sourcesLabel}</TraceTitle>
                </TraceLine>
              </TraceCollapsibleTrigger>
              {!open &&
                cited.slice(0, QUICK_SOURCES).map((chunk) => {
                  const number = words.number(chunk, references)
                  const mark = words.mark(chunk, references)
                  const name =
                    chunk.document_name || t('sources.unknownDocument')
                  return (
                    <button
                      key={`${chunk.dataset_id ?? ''}:${chunk.id}`}
                      type="button"
                      data-source-preview={chunk.id}
                      aria-current={selected === chunk || undefined}
                      aria-label={`${t('chat.citation.viewInPanel')} · ${words.label(chunk, references)}`}
                      title={name}
                      onClick={withTriggerFocus(() => onOpen(chunk))}
                      className={cn(
                        'inline-flex h-[var(--control-height-sm)] min-w-0 items-center gap-space-xs rounded-radius-md border border-line px-space-sm text-xs text-fg-muted hover:bg-fill-hover hover:text-fg',
                        'aria-[current=true]:border-line-focus aria-[current=true]:bg-accent-soft aria-[current=true]:text-accent-fg',
                        FOCUS,
                      )}
                    >
                      <SourceTile chunk={chunk} size="xs" />
                      {number && (
                        <span className="shrink-0 text-citation-fg">
                          {number}
                        </span>
                      )}
                      <span className="max-w-36 truncate">
                        {getSourceTitle(name)}
                      </span>
                      {mark && (
                        <span className="shrink-0 text-citation-fg">
                          {mark}
                        </span>
                      )}
                    </button>
                  )
                })}
            </div>
            <button
              type="button"
              data-retrieval-summary
              onClick={withTriggerFocus(onShowAll)}
              className={cn(
                'min-w-0 rounded-radius-sm px-space-sm py-space-xs text-start text-xs text-fg-subtle hover:text-fg',
                FOCUS,
              )}
            >
              {t('chat.thread.retrievedCited', {
                count: found,
                cited: cited.length,
              })}
            </button>
          </div>
          <TraceCollapsibleContent className="ps-space-sm">
            <ul className="grid gap-space-2xs sm:grid-cols-2">
              {cited.map((chunk) => {
                const place = words.place(chunk, references)
                const score = readRetrievalScore(chunk.similarity)
                const name = chunk.document_name || t('sources.unknownDocument')
                return (
                  <li key={`${chunk.dataset_id ?? ''}:${chunk.id}`}>
                    <button
                      type="button"
                      data-source-chunk={chunk.id}
                      aria-current={selected === chunk || undefined}
                      aria-label={words.label(chunk, references)}
                      onClick={withTriggerFocus(() => onOpen(chunk))}
                      className={cn(
                        'flex w-full min-w-0 items-center gap-space-sm rounded-radius-lg border border-transparent px-space-sm py-space-xs text-start transition-colors hover:border-line-subtle hover:bg-fill-hover motion-reduce:transition-none',
                        'aria-[current=true]:border-line-focus aria-[current=true]:bg-accent-soft',
                        FOCUS,
                      )}
                    >
                      <TraceLine className="w-full">
                        <SourceTile chunk={chunk} size="md" />
                        <span className="min-w-0 flex-1">
                          <TraceTitle
                            className="line-clamp-2 text-sm [overflow-wrap:anywhere] whitespace-normal text-fg"
                            title={name}
                          >
                            {name}
                          </TraceTitle>
                          <TraceDescription className="block truncate text-xs">
                            {score !== null
                              ? t('chat.thread.relevance', {
                                  score: formatRetrievalScore(score, locale),
                                })
                              : truncateText(toPlainText(chunk.content), 60)}
                          </TraceDescription>
                        </span>
                        <span
                          aria-hidden="true"
                          className="shrink-0 text-xs text-fg-subtle"
                        >
                          {place}
                        </span>
                      </TraceLine>
                    </button>
                  </li>
                )
              })}
            </ul>
            <button
              type="button"
              onClick={withTriggerFocus(onShowAll)}
              data-source-all
              className={cn(
                'mt-space-2xs inline-flex items-center gap-space-xs rounded-radius-md px-space-sm py-space-xs text-xs text-fg-muted hover:bg-fill-hover hover:text-fg',
                FOCUS,
              )}
            >
              {t('chat.thread.allSources', { count: found })}
              <ChevronRight aria-hidden="true" className="size-icon-xs" />
            </button>
          </TraceCollapsibleContent>
        </TraceCollapsible>
      </Trace>
    </section>
  )
}
