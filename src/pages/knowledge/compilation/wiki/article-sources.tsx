import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { withTriggerFocus } from '@/components/chat/use-return-focus'
import { FileKindTile } from '@/components/patterns/file-kind-tile'
import { Button } from '@/components/ui/button'
import { useDocumentsByIds } from '@/hooks/use-document-request'
import type { Document } from '@/types/api'
import { Feedback } from '../common'
import { preloadOriginal } from './reading-panel'

/** A document the text was written from, under the number it is shown with. */
export interface NumberedSource {
  number: number
  id: string
  /** Missing while it loads, and for a document that is gone or out of reach. */
  document?: Document
}

const SHORT_LIST = 8
/** The most a request for documents by ID can answer. */
const MOST_NAMES = 100

/** What a text rests on, each document once, in the order of its numbers. */
export const numberSources = (dataset: string, ids?: string[]) => ({
  dataset,
  sources: [...new Set(ids)]
    .filter((id) => id && !['.', '..', dataset].includes(id))
    .map((id, index): NumberedSource => ({ number: index + 1, id })),
})
type Sources = ReturnType<typeof numberSources>

function useNames(dataset: string, group: NumberedSource[]) {
  const documents = useDocumentsByIds(
    dataset,
    group.map(({ id }) => id),
  )
  const named = group.map((source) => ({
    ...source,
    document: documents.data?.find(({ id }) => id === source.id),
  }))
  return { named, documents }
}

/** The number a source goes by, as on the citations of an answer. */
function SourceNumber({ number }: { number: number }) {
  return (
    <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-radius-md bg-citation-bg px-space-xs text-xs leading-none font-semibold text-citation-fg tabular-nums">
      {number}
    </span>
  )
}

/** Under the title: which documents this rests on, one click from each. */
export function SourceSummary({
  sources: { dataset, sources },
  onOpen,
}: {
  sources: Sources
  onOpen: (source: NumberedSource) => void
}) {
  const { t } = useTranslation()
  const { named } = useNames(dataset, sources.slice(0, MOST_NAMES))
  if (!sources.length) return null
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-space-xs text-sm text-fg-muted">
      <span>
        {t('knowledge.compilation.sourceCount', { count: sources.length })}
      </span>
      {named
        .filter(({ document }) => document)
        .slice(0, 2)
        .map((source) => (
          <Button
            key={source.id}
            type="button"
            variant="ghost"
            size="sm"
            className="wiki-source-chip"
            aria-label={t('knowledge.compilation.openSource', {
              number: source.number,
              name: source.document?.name,
            })}
            onPointerEnter={preloadOriginal}
            onFocus={preloadOriginal}
            onClick={withTriggerFocus(() => onOpen(source))}
          >
            <SourceNumber number={source.number} />
            <span className="truncate">{source.document?.name}</span>
          </Button>
        ))}
    </div>
  )
}

/** The numbered list after the text. A long one is read in parts, on demand. */
export function SourceList({
  sources: { dataset, sources },
  active,
  onOpen,
}: {
  sources: Sources
  active?: string
  onOpen: (source: NumberedSource) => void
}) {
  const { t } = useTranslation()
  const [shown, show] = useState(SHORT_LIST)
  const count = sources.length
  if (!count) return null
  const all = shown >= count
  // Up to the end of a request that has been made, then one request further.
  const next = shown < MOST_NAMES ? MOST_NAMES : shown + MOST_NAMES
  const groups = []
  for (let from = 0; from < Math.min(shown, count); from += MOST_NAMES)
    groups.push(
      <SourceGroup
        key={from}
        dataset={dataset}
        group={sources.slice(from, from + MOST_NAMES)}
        shown={shown - from}
        active={active}
        onOpen={onOpen}
      />,
    )
  return (
    <section
      aria-label={t('knowledge.compilation.sources')}
      className="wiki-sources"
    >
      <h3>{t('knowledge.compilation.sources')}</h3>
      <ol>{groups}</ol>
      {count > SHORT_LIST && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={all}
          onClick={() => show(all ? SHORT_LIST : next)}
        >
          {all
            ? t('knowledge.compilation.fewerSources')
            : next >= count
              ? t('knowledge.compilation.allSources', { count })
              : t('knowledge.compilation.moreSources', { shown, total: count })}
        </Button>
      )}
    </section>
  )
}

/** As many documents as one request can name. */
function SourceGroup({
  dataset,
  group,
  shown,
  active,
  onOpen,
}: {
  dataset: string
  group: NumberedSource[]
  shown: number
  active?: string
  onOpen: (source: NumberedSource) => void
}) {
  const { t } = useTranslation()
  const { named, documents } = useNames(dataset, group)
  if (documents.isError && !documents.data)
    return (
      <li className="wiki-source">
        <Feedback
          error={documents.error}
          retry={() => void documents.refetch()}
        />
      </li>
    )
  return named.slice(0, shown).map((source) => {
    const { number, id, document } = source
    if (!document)
      return (
        <li key={id} className="wiki-source text-fg-subtle">
          <SourceNumber number={number} />
          {documents.isPending
            ? t('knowledge.common.loading')
            : t('knowledge.compilation.sourceGone')}
        </li>
      )
    return (
      <li key={id}>
        <button
          type="button"
          className="wiki-source"
          aria-current={id === active || undefined}
          aria-label={t('knowledge.compilation.openSource', {
            number,
            name: document.name,
          })}
          onPointerEnter={preloadOriginal}
          onFocus={preloadOriginal}
          onClick={withTriggerFocus(() => onOpen(source))}
        >
          <SourceNumber number={number} />
          <FileKindTile name={document.name} size="sm" />
          <span className="min-w-0 break-words">{document.name}</span>
        </button>
      </li>
    )
  })
}
