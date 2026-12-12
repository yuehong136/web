import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronRight } from 'lucide-react'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import {
  formatRetrievalScore,
  readRetrievalScore,
} from '@/lib/knowledge/retrieval-score'
import { cn } from '@/lib/utils'
import { getCitationNumber, getSourceTitle } from './citation-utils'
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
  onOpen,
  onShowAll,
}: SourceStripProps) {
  const { t, i18n } = useTranslation()
  const listId = useId()
  const [open, setOpen] = useState(false)
  const selected = useActiveCitation()
  const locale = i18n.resolvedLanguage ?? i18n.language
  const sources = cited.length ? cited : references
  if (!sources.length) return null
  const sourcesLabel = t('chat.thread.sources', { count: sources.length })
  return (
    <section
      aria-label={sourcesLabel}
      data-source-strip
      className="min-w-0 space-y-space-sm"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-space-xs">
        <div className="flex max-w-full min-w-0 items-center gap-space-xs">
          <button
            type="button"
            data-source-toggle
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => setOpen((value) => !value)}
            className={cn(
              'inline-flex h-[var(--control-height-sm)] shrink-0 items-center gap-space-xs rounded-radius-md px-space-sm text-xs text-fg-muted transition-colors hover:bg-fill-hover hover:text-fg motion-reduce:transition-none',
              FOCUS,
            )}
          >
            {sourcesLabel}
            <ChevronDown
              aria-hidden="true"
              className={cn(
                'size-icon-xs text-fg-subtle transition-transform motion-reduce:transition-none',
                open && 'rotate-180',
              )}
            />
          </button>
          {!open &&
            cited.slice(0, QUICK_SOURCES).map((chunk) => {
              const number = getCitationNumber(chunk, references)
              const name = chunk.document_name || t('sources.unknownDocument')
              return (
                <button
                  key={number}
                  type="button"
                  data-source-preview={chunk.id}
                  aria-current={selected === chunk || undefined}
                  aria-label={`${t('chat.citation.viewInPanel')} · ${t('reference.marker.label', { index: number, name })}`}
                  title={name}
                  onClick={withTriggerFocus(() => onOpen(chunk))}
                  className={cn(
                    'inline-flex h-[var(--control-height-sm)] min-w-0 items-center gap-space-xs rounded-radius-md border border-line px-space-sm text-xs text-fg-muted hover:bg-fill-hover hover:text-fg',
                    'aria-[current=true]:border-line-focus aria-[current=true]:bg-accent-soft aria-[current=true]:text-accent-fg',
                    FOCUS,
                  )}
                >
                  <SourceTile chunk={chunk} size="xs" />
                  <span className="max-w-36 truncate">
                    {getSourceTitle(name)}
                  </span>
                  <span className="font-mono text-citation-fg">{number}</span>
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
          {cited.length
            ? t('chat.thread.retrievedCited', {
                count: references.length,
                cited: cited.length,
              })
            : t('chat.thread.retrieved', { count: references.length })}
        </button>
      </div>
      <div id={listId} hidden={!open}>
        {open && (
          <ul className="grid gap-space-2xs sm:grid-cols-2">
            {sources.map((chunk) => {
              const number = getCitationNumber(chunk, references)
              const score = readRetrievalScore(chunk.similarity)
              const name = chunk.document_name || t('sources.unknownDocument')
              return (
                <li key={`${chunk.dataset_id ?? ''}:${chunk.id}`}>
                  <button
                    type="button"
                    data-source-chunk={chunk.id}
                    aria-current={selected === chunk || undefined}
                    aria-label={t('reference.marker.label', {
                      index: number,
                      name,
                    })}
                    onClick={withTriggerFocus(() => onOpen(chunk))}
                    className={cn(
                      'flex w-full min-w-0 items-center gap-space-sm rounded-radius-lg border border-transparent px-space-sm py-space-xs text-start transition-colors hover:border-line-subtle hover:bg-fill-hover motion-reduce:transition-none',
                      'aria-[current=true]:border-line-focus aria-[current=true]:bg-accent-soft',
                      FOCUS,
                    )}
                  >
                    <SourceTile chunk={chunk} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-fg">
                        {name}
                      </span>
                      <span className="block truncate text-xs text-fg-subtle">
                        {score !== null
                          ? t('chat.thread.relevance', {
                              score: formatRetrievalScore(score, locale),
                            })
                          : truncateText(toPlainText(chunk.content), 60)}
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      className="font-mono text-xs text-fg-subtle"
                    >
                      {number}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        <button
          type="button"
          onClick={withTriggerFocus(onShowAll)}
          data-source-all
          className={cn(
            'mt-space-2xs inline-flex items-center gap-space-xs rounded-radius-md px-space-sm py-space-xs text-xs text-fg-muted hover:bg-fill-hover hover:text-fg',
            FOCUS,
          )}
        >
          {t('chat.thread.allSources', { count: references.length })}
          <ChevronRight aria-hidden="true" className="size-icon-xs" />
        </button>
      </div>
    </section>
  )
}
