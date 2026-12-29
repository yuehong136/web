import { useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { knowledgeAPI } from '@/api/knowledge'
import { CitationPager } from '@/components/chat/citation-pager'
import type { OriginalDocumentProps } from '@/components/chat/evidence-source-reader'
import type { InspectorPanelProps } from '@/components/patterns/inspector'
import { Button } from '@/components/ui/button'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { ROUTES } from '@/constants'
import { compilationKeys } from '@/hooks/use-knowledge-compilation'
import { ensureLocaleLoaded, getCurrentLanguage } from '@/locales/i18n'
import type { NumberedSource } from './article-sources'
import { HistoryPanel } from './history-panel'

// The viewers and their strings come with the first original that is opened.
const OriginalDocument = lazyPanel<OriginalDocumentProps>(async () => {
  const [module] = await Promise.all([
    import('@/components/chat/evidence-source-reader'),
    ensureLocaleLoaded(getCurrentLanguage(), ['preview-errors']),
  ])
  return { default: module.OriginalDocument }
})
export const preloadOriginal = () => void OriginalDocument.preload()

/** Asking for this many passages at a time keeps the address of a request short. */
const PASSAGES_PER_REQUEST = 100
const MOST_REQUESTS = 5

/** The passages of one document that the text was written from, in reading order. */
async function readPassages(
  dataset: string,
  doc: string,
  passages: readonly string[],
) {
  const requests = []
  for (
    let at = 0;
    at < passages.length && requests.length < MOST_REQUESTS;
    at += PASSAGES_PER_REQUEST
  )
    requests.push(
      knowledgeAPI.document.listChunks({
        kb_id: dataset,
        doc_id: doc,
        chunk_ids: passages.slice(at, at + PASSAGES_PER_REQUEST),
        page: 1,
        size: PASSAGES_PER_REQUEST,
      }),
    )
  const wanted = new Set(passages)
  return (await Promise.all(requests)).flatMap(({ chunks }) =>
    chunks
      .filter(({ chunk_id }) => wanted.has(chunk_id))
      .map(({ chunk_id, content_with_weight, positions }) => ({
        id: chunk_id,
        content: content_with_weight,
        positions,
      })),
  )
}

/** What is open beside the text. */
export type ReadingPanel =
  | {
      kind: 'source'
      source: NumberedSource
      /** The passages of all sources the text was written from. */
      passages?: readonly string[]
    }
  | {
      kind: 'history'
      slug: string
      title: string
      onRestore?: (content: string) => void
    }

/**
 * The panel beside the text: a source, opened at the first passage the text
 * rests on, or the versions of the page.
 */
export function useReadingPanel(dataset: string, scopeKey: string) {
  const { t } = useTranslation()
  const [panel, open] = useState<ReadingPanel | null>(null)
  const [position, setPosition] = useState({ source: '', index: 0 })
  const source = panel?.kind === 'source' ? panel : undefined
  const document = source?.source.document
  const doc = source?.source.id ?? ''
  const passages = source?.passages ?? []
  const found = useQuery({
    queryKey: compilationKeys.result(dataset, 'passages', doc, ...passages),
    queryFn: () => readPassages(dataset, doc, passages),
    enabled: !!doc && passages.length > 0,
    retry: false,
  })
  const index = position.source === doc ? position.index : 0
  const inspector: InspectorPanelProps = {
    open: panel !== null,
    onOpenChange: (stays) => {
      if (!stays) open(null)
    },
    scopeKey,
    ...(source && document
      ? {
          title: document.name,
          description: t('knowledge.compilation.sourceNumber', {
            number: source.source.number,
          }),
          flush: true,
          actions: (
            <>
              <CitationPager
                position={index}
                count={found.data?.length ?? 0}
                onStep={(delta) =>
                  setPosition({ source: doc, index: index + delta })
                }
              />
              <Button asChild variant="ghost" size="icon-sm">
                <Link
                  to={`${ROUTES.KNOWLEDGE}/${encodeURIComponent(dataset)}/documents/${encodeURIComponent(doc)}/chunks`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t('knowledge.compilation.sourceDocument')}
                  title={t('knowledge.compilation.sourceDocument')}
                >
                  <ExternalLink aria-hidden className="size-icon-sm" />
                </Link>
              </Button>
            </>
          ),
          // Without a passage to go to, the document still opens at its start.
          content: (
            <div className="flex h-full min-h-0 flex-col">
              <OriginalDocument
                key={doc}
                source={{
                  kind: 'document',
                  documentId: doc,
                  documentName: document.name,
                }}
                chunk={found.data?.[index]}
              />
            </div>
          ),
        }
      : {
          title: t('knowledge.compilation.versions'),
          content: panel?.kind === 'history' && (
            <HistoryPanel
              key={panel.slug}
              id={dataset}
              slug={panel.slug}
              title={panel.title}
              onRestore={
                panel.onRestore
                  ? (content) => {
                      open(null)
                      panel.onRestore?.(content)
                    }
                  : undefined
              }
            />
          ),
        }),
  }
  return { panel, open, inspector }
}
export type PanelControl = ReturnType<typeof useReadingPanel>
