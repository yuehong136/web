import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { FileKindTile } from '@/components/patterns/file-kind-tile'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ROUTES } from '@/constants'
import { useDocumentsByIds } from '@/hooks/use-document-request'
import { documentIdsOf } from '../graph-text'
import { DetailSection } from './detail-section'

/** Names are looked up this many at a time: a hub may be in every document. */
const PAGE = 20

interface SourceDocumentsProps {
  knowledgeBaseId: string
  properties: Record<string, unknown>
}

/** The documents an entity or a relation was found in. Building the graph
 * keeps the document only, not the passage. */
export function SourceDocuments({
  knowledgeBaseId,
  properties,
}: SourceDocumentsProps) {
  const { t } = useTranslation()
  const [limit, setLimit] = useState(PAGE)
  const ids = useMemo(() => documentIdsOf(properties), [properties])
  // Each page is a request of its own, so that more names come in below the
  // ones already there.
  const pages = Array.from(
    { length: Math.ceil(Math.min(limit, ids.length) / PAGE) },
    (_, page) => ids.slice(page * PAGE, (page + 1) * PAGE),
  )
  if (!ids.length) return null
  const rest = ids.length - limit
  return (
    <DetailSection
      title={t('knowledge.graph.panel.sources')}
      count={ids.length}
    >
      {pages.map((page) => (
        <SourcePage
          key={page[0]}
          ids={page}
          knowledgeBaseId={knowledgeBaseId}
        />
      ))}
      {rest > 0 && (
        <Button
          type="button"
          variant="link"
          size="sm"
          className="px-0"
          onClick={() => setLimit(limit + PAGE)}
        >
          {t('knowledge.graph.panel.moreSources', {
            count: Math.min(rest, PAGE),
          })}
        </Button>
      )}
    </DetailSection>
  )
}

function SourcePage({
  ids,
  knowledgeBaseId,
}: {
  ids: readonly string[]
  knowledgeBaseId: string
}) {
  const { t } = useTranslation()
  const { data, isPending, refetch } = useDocumentsByIds(knowledgeBaseId, ids)
  if (isPending)
    return (
      <Skeleton
        lines={Math.min(ids.length, 3)}
        aria-label={t('knowledge.common.loading')}
      />
    )
  if (!data)
    return (
      <p className="flex items-center gap-space-sm text-sm text-fg-muted">
        {t('knowledge.graph.panel.sourcesFailed')}
        <Button
          type="button"
          variant="link"
          size="sm"
          className="px-0"
          onClick={() => void refetch()}
        >
          {t('knowledge.common.retry')}
        </Button>
      </p>
    )
  const missing = ids.length - data.length
  return (
    <>
      <ul className="-mx-space-sm">
        {data.map((document) => (
          <li key={document.id}>
            <Link
              to={`${ROUTES.KNOWLEDGE}/${knowledgeBaseId}/documents/${document.id}/chunks`}
              className="flex min-h-[var(--control-height)] items-center gap-space-sm rounded-radius-md px-space-sm text-sm text-fg focus-ring-inset hover:bg-fill-hover"
            >
              <FileKindTile name={document.name} size="sm" />
              <span className="min-w-0 truncate" title={document.name}>
                {document.name}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {missing > 0 && (
        <p className="py-space-2xs text-xs text-fg-subtle">
          {t('knowledge.graph.panel.missingSources', { count: missing })}
        </p>
      )}
    </>
  )
}
