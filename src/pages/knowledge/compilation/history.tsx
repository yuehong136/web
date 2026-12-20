import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { compilationAPI } from '@/api/knowledge-compilation'
import { Button } from '@/components/ui/button'
import { compilationKeys } from '@/hooks/use-knowledge-compilation'
import { Feedback, Pager } from './common'
import { Markdown } from './markdown'
import { DownloadMarkdown } from './article-tools'

export function History({
  id,
  slug,
  beginEdit,
}: {
  id: string
  slug: string
  beginEdit: (content: string) => void
}) {
  const { t } = useTranslation()
  const [enabled, toggle] = useState(false)
  const [page, change] = useState(1)
  const [selected, choose] = useState('')
  const [compare, setCompare] = useState(true)
  const versions = useQuery({
    queryKey: compilationKeys.result(id, 'versions', slug, page),
    queryFn: ({ signal }) => compilationAPI.revisions(id, slug, page, signal),
    enabled,
    retry: false,
  })
  const detail = useQuery({
    queryKey: compilationKeys.result(id, 'revision', slug, selected),
    queryFn: ({ signal }) =>
      compilationAPI.revision(id, slug, selected, signal),
    enabled: enabled && !!selected,
    retry: false,
    gcTime: 0,
  })
  return (
    <details onToggle={(event) => toggle(event.currentTarget.open)}>
      <summary className="cursor-pointer">
        {t('knowledge.compilation.versions')}
      </summary>
      <Feedback error={versions.error} retry={() => void versions.refetch()} />
      {versions.isPending && t('knowledge.common.loading')}
      {versions.data?.total === 0 && t('knowledge.compilation.empty')}
      {versions.data?.commits.map((item) => (
        <div
          key={item.id}
          className="min-w-0 space-y-space-xs border-b border-line py-space-sm"
        >
          <button
            type="button"
            aria-expanded={item.id === selected}
            onClick={() => {
              choose(item.id === selected ? '' : item.id)
              setCompare(true)
            }}
            className="flex w-full cursor-pointer flex-wrap justify-between gap-space-xs text-left break-words focus-ring hover:underline"
          >
            <strong className="min-w-0">{item.comments || item.title}</strong>
            <time className="text-xs text-fg-muted">
              {new Date(item.create_time).toLocaleString()}
            </time>
          </button>
          {item.id === selected && (
            <>
              <Feedback
                error={detail.error}
                retry={() => void detail.refetch()}
              />
              {detail.isPending && t('knowledge.common.loading')}
              {detail.isSuccess && (
                <>
                  <div className="flex flex-wrap gap-space-xs">
                    <Button
                      type="button"
                      variant={compare ? 'secondary' : 'ghost'}
                      size="sm"
                      aria-pressed={compare}
                      onClick={() => setCompare(true)}
                    >
                      {t('knowledge.compilation.changes')}
                    </Button>
                    <Button
                      type="button"
                      variant={compare ? 'ghost' : 'secondary'}
                      size="sm"
                      aria-pressed={!compare}
                      onClick={() => setCompare(false)}
                    >
                      {t('knowledge.compilation.revision')}
                    </Button>
                  </div>
                  {compare ? (
                    <pre className="max-h-96 overflow-auto rounded-radius-sm bg-sunken p-space-xs text-xs break-words whitespace-pre-wrap">
                      {detail.data.diff.split('\n').map((line, index) => (
                        <span
                          className={
                            line.startsWith('+')
                              ? 'text-success-fg'
                              : line.startsWith('-')
                                ? 'text-danger-fg'
                                : undefined
                          }
                          key={index}
                        >
                          {line}
                          {'\n'}
                        </span>
                      ))}
                    </pre>
                  ) : (
                    <>
                      <Markdown text={detail.data.content_after} />
                      <div className="flex flex-wrap gap-space-xs">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => beginEdit(detail.data.content_after)}
                        >
                          {t('knowledge.compilation.editRevision')}
                        </Button>
                        <DownloadMarkdown
                          title={item.title}
                          content={detail.data.content_after}
                        />
                      </div>
                    </>
                  )}
                </>
              )}
            </>
          )}
        </div>
      ))}
      <Pager
        page={page}
        total={versions.data?.total ?? 0}
        change={(value) => {
          choose('')
          change(value)
        }}
      />
    </details>
  )
}
