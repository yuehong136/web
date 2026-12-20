import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { readDocumentParser } from '@/api/knowledge-document-parser'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/constants'
import { compilationKeys } from '@/hooks/use-knowledge-compilation'
import { downloadTextFile } from '@/lib/download'
import { Feedback, Pager } from './common'

export function DownloadMarkdown({
  title,
  content,
}: {
  title: string
  content: string
}) {
  const { t } = useTranslation()
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={() => {
        const name =
          title
            .replace(/[^\p{L}\p{N} _-]/gu, '_')
            .trim()
            .slice(0, 60) || 'Wiki'
        downloadTextFile(content, name + '.md', 'text/markdown')
      }}
    >
      {t('knowledge.compilation.download')}
    </Button>
  )
}

function Source({ id, doc }: { id: string; doc: string }) {
  const { t } = useTranslation()
  const source = useQuery({
    queryKey: compilationKeys.result(id, 'reference', doc),
    queryFn: () => readDocumentParser(id, doc),
    retry: false,
    gcTime: 0,
  })
  if (source.error)
    return <Feedback error={source.error} retry={() => void source.refetch()} />
  if (source.isPending) return t('knowledge.common.loading')
  if (!source.data.enabled) return source.data.name
  return (
    <Link
      className="text-accent-fg focus-ring hover:underline"
      to={
        ROUTES.KNOWLEDGE +
        '/' +
        encodeURIComponent(id) +
        '/documents/' +
        encodeURIComponent(doc) +
        '/chunks'
      }
      target="_blank"
      rel="noopener noreferrer"
    >
      {source.data.name}
    </Link>
  )
}

export function Sources({ id, docs }: { id: string; docs?: string[] }) {
  const { t } = useTranslation()
  const [open, toggle] = useState(false)
  const [page, change] = useState(1)
  const sources = [
    ...new Set(docs?.filter((doc) => doc && !['.', '..', id].includes(doc))),
  ]
  if (!sources.length) return null
  const current = Math.min(page, Math.ceil(sources.length / 20))
  return (
    <details onToggle={(event) => toggle(event.currentTarget.open)}>
      <summary className="cursor-pointer focus-ring">
        {t('knowledge.compilation.sources')} ({sources.length})
      </summary>
      {open && (
        <>
          <ul className="space-y-space-xs py-space-xs break-words">
            {sources.slice((current - 1) * 20, current * 20).map((doc) => (
              <li key={doc}>
                <Source id={id} doc={doc} />
              </li>
            ))}
          </ul>
          <Pager page={current} total={sources.length} change={change} />
        </>
      )}
    </details>
  )
}
