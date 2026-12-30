import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { compilationAPI, type Revision } from '@/api/knowledge-compilation'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Skeleton } from '@/components/ui/skeleton'
import { compilationKeys } from '@/hooks/use-knowledge-compilation'
import { formatRelativeTime, formatTimestampDetailed } from '@/lib/utils'
import { DownloadMarkdown } from '../article-tools'
import { Feedback, Pager } from '../common'
import { Markdown } from '../markdown'

/** What the server calls a version it wrote itself. */
const ORIGINS: Record<string, string> = {
  'Generate Wiki page': 'knowledge.compilation.versionGenerated',
  'Edit Wiki page': 'knowledge.compilation.versionEdited',
  'Generate artifact': 'knowledge.compilation.versionGenerated',
  'Edit artifact': 'knowledge.compilation.versionEdited',
}

export function HistoryPanel({
  id,
  slug,
  title,
  onRestore,
}: {
  id: string
  slug: string
  /** What the page is called now, for the file of a version. */
  title: string
  /** Continues from this text as a draft; nothing is saved yet. */
  onRestore?: (content: string) => void
}) {
  const { t } = useTranslation()
  const [page, change] = useState(1)
  const [selected, choose] = useState('')
  const versions = useQuery({
    queryKey: compilationKeys.result(id, 'versions', slug, page),
    queryFn: ({ signal }) => compilationAPI.revisions(id, slug, page, signal),
    retry: false,
  })
  const name = ({ title, comments }: Revision) =>
    comments || (ORIGINS[title] ? t(ORIGINS[title]) : title)
  if (versions.isError)
    return (
      <Feedback error={versions.error} retry={() => void versions.refetch()} />
    )
  if (versions.isPending)
    return (
      <output className="block">
        <span className="sr-only">{t('knowledge.common.loading')}</span>
        <Skeleton lines={4} />
      </output>
    )
  if (!versions.data.total)
    return (
      <p className="text-sm text-fg-muted">
        {t('knowledge.compilation.noVersions')}
      </p>
    )
  return (
    <>
      <ol className="space-y-space-2xs">
        {versions.data.commits.map((item, index) => (
          <li key={item.id}>
            <button
              type="button"
              aria-expanded={item.id === selected}
              onClick={() => choose(item.id === selected ? '' : item.id)}
              className="wiki-entry"
            >
              <span className="min-w-0 flex-1 truncate font-medium text-fg">
                {name(item)}
              </span>
              <time
                dateTime={new Date(item.create_time).toISOString()}
                title={formatTimestampDetailed(item.create_time)}
                className="shrink-0 text-xs"
              >
                {formatRelativeTime(item.create_time)}
              </time>
            </button>
            {item.id === selected && (
              <Version
                id={id}
                slug={slug}
                title={title}
                version={item.id}
                savedAt={item.create_time}
                latest={page === 1 && index === 0}
                onRestore={onRestore}
              />
            )}
          </li>
        ))}
      </ol>
      <Pager
        page={page}
        total={versions.data.total}
        change={(value) => {
          choose('')
          change(value)
        }}
      />
    </>
  )
}

function Version({
  id,
  slug,
  title,
  version,
  savedAt,
  latest,
  onRestore,
}: {
  id: string
  slug: string
  title: string
  version: string
  savedAt: number
  latest: boolean
  onRestore?: (content: string) => void
}) {
  const { t } = useTranslation()
  const [view, setView] = useState<'changes' | 'text'>('changes')
  const detail = useQuery({
    queryKey: compilationKeys.result(id, 'revision', slug, version),
    queryFn: ({ signal }) => compilationAPI.revision(id, slug, version, signal),
    retry: false,
    gcTime: 0,
  })
  if (detail.isError)
    return <Feedback error={detail.error} retry={() => void detail.refetch()} />
  if (detail.isPending)
    return (
      <output className="block p-space-sm">
        <span className="sr-only">{t('knowledge.common.loading')}</span>
        <Skeleton lines={3} />
      </output>
    )
  return (
    <div className="space-y-space-sm px-space-sm pt-space-xs pb-space-md">
      <div className="flex flex-wrap items-center justify-between gap-space-xs">
        <SegmentedControl
          size="sm"
          aria-label={t('knowledge.compilation.versionView')}
          value={view}
          onValueChange={setView}
          options={[
            { value: 'changes', label: t('knowledge.compilation.changes') },
            { value: 'text', label: t('knowledge.compilation.revision') },
          ]}
        />
        {!latest && (
          <div className="flex items-center gap-space-2xs">
            <DownloadMarkdown
              title={title}
              content={detail.data.content_after}
              savedAt={savedAt}
            />
            {onRestore && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onRestore(detail.data.content_after)}
              >
                {t('knowledge.compilation.editRevision')}
              </Button>
            )}
          </div>
        )}
      </div>
      {view === 'text' ? (
        <Markdown text={detail.data.content_after} />
      ) : (
        <Changes diff={detail.data.diff} />
      )}
    </div>
  )
}

/** The changed lines, without the file names a unified diff starts with. */
function Changes({ diff }: { diff: string }) {
  const { t } = useTranslation()
  const lines = diff
    .split('\n')
    .filter((line) => !/^(---|\+\+\+)( |$)/.test(line))
  if (!lines.some((line) => /^[+-]/.test(line)))
    return (
      <p className="text-sm text-fg-muted">
        {t('knowledge.compilation.noChanges')}
      </p>
    )
  return (
    <pre className="font-interface overflow-x-auto rounded-radius-md bg-sunken p-space-sm text-sm break-words whitespace-pre-wrap">
      {lines.map((line, index) =>
        line.startsWith('@@') ? (
          <span key={index} aria-hidden className="block text-fg-subtle">
            …
          </span>
        ) : (
          <span
            key={index}
            className={
              line.startsWith('+')
                ? 'block bg-success-soft text-success-fg'
                : line.startsWith('-')
                  ? 'block bg-danger-soft text-danger-fg'
                  : 'block text-fg-muted'
            }
          >
            {line || ' '}
          </span>
        ),
      )}
    </pre>
  )
}
