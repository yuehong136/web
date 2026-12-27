import { useMemo } from 'react'
import { ArrowLeft, ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { DocumentPreview } from '@/components/knowledge/document-preview'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import { Watermark } from '@/components/ui/watermark'
import { usePreviewResource } from '@/hooks/use-preview-resource'
import { createSourceLocation } from '@/lib/knowledge/source-location'
import { useTypedTranslation } from '@/locales/use-typed-translation'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import { CitationPager } from './citation-pager'
import { getCitationNumber, isCitedChunk } from './citation-utils'
import {
  getOriginalSource,
  getOriginalSourceLink,
  type OriginalSource,
} from './reference-meta'
import { SourceTile } from './source-tile'
import { useSourceWatermark } from './use-source-watermark'
import './evidence-source-reader.css'

export interface EvidenceSourceReaderProps {
  chunk: ReferenceChunk
  references: ReferenceChunk[]
  cited?: ReferenceChunk[] | null
  onSelectChunk: (chunk: ReferenceChunk) => void
  onBack: () => void
}

/** The document a citation came from, opened at the cited passage. Paging
 * through the citations moves it along, within a document and between them. */
export function EvidenceSourceReader({
  chunk,
  references,
  cited,
  onSelectChunk,
  onBack,
}: EvidenceSourceReaderProps) {
  const { t } = useTranslation()
  const { t: tw } = useTypedTranslation('chat.aiWorkspace')
  const sequence = cited?.length ? cited : references
  const position = sequence.indexOf(chunk)
  const original = getOriginalSource(chunk)
  const link = original && getOriginalSourceLink(original)
  const isCited = isCitedChunk(chunk, cited)
  return (
    <div className="evidence-reader">
      <header className="evidence-reader-head">
        <Tooltip content={t('knowledge.preview.passage.backToDetail')} asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('knowledge.preview.passage.backToDetail')}
            onClick={onBack}
          >
            <ArrowLeft aria-hidden className="size-icon-sm" />
          </Button>
        </Tooltip>
        <SourceTile chunk={chunk} size="sm" />
        <div
          className="min-w-0 flex-1"
          aria-live="polite"
          aria-atomic="true"
          title={chunk.document_name}
        >
          <p className="truncate text-sm font-medium text-fg">
            {chunk.document_name || t('sources.unknownDocument')}
          </p>
          <p className="truncate text-xs text-fg-muted">
            {isCited
              ? tw('sourceNumber', {
                  number: getCitationNumber(chunk, references),
                })
              : isCited === false && tw('notCited')}
          </p>
        </div>
        <CitationPager
          position={position}
          count={sequence.length}
          onStep={(delta) => onSelectChunk(sequence[position + delta])}
        />
        {link && (
          <Tooltip content={t(link.hintKey)}>
            <Button asChild variant="ghost" size="icon-sm">
              <a
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t(link.hintKey)}
              >
                <ExternalLink aria-hidden className="size-icon-sm" />
              </a>
            </Button>
          </Tooltip>
        )}
      </header>
      {original?.kind === 'document' ? (
        <OriginalDocument source={original} chunk={chunk} />
      ) : (
        // Paging can reach a source that is no document. The reader stays,
        // and with it the pager under the reader's hand.
        <div className="evidence-reader-empty">
          <p>
            {link ? t('knowledge.preview.passage.webSource') : tw('noOriginal')}
          </p>
          {link && (
            <Button asChild variant="outline" size="sm">
              <a href={link.href} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden className="size-icon-sm" />
                {t(link.labelKey)}
              </a>
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

export interface OriginalDocumentProps {
  source: Extract<OriginalSource, { kind: 'document' }>
  /** The passage to open at; the document opens at its start without one. */
  chunk?: Pick<ReferenceChunk, 'id' | 'content' | 'positions'>
}

/** The original alone, for panels that have a header of their own. */
export function OriginalDocument({ source, chunk }: OriginalDocumentProps) {
  const watermark = useSourceWatermark()
  const resource = usePreviewResource({
    docId: source.documentId,
    docName: source.documentName,
  })
  const { id, content, positions } = chunk ?? {}
  const location = useMemo(
    () =>
      id === undefined
        ? undefined
        : createSourceLocation({ id, content, positions }),
    [id, content, positions],
  )
  return (
    <Watermark
      content={watermark}
      fontSize={12}
      gap={[80, 80]}
      className="min-h-0 flex-1"
    >
      <DocumentPreview
        resource={resource}
        docName={source.documentName}
        location={location}
        hideHeader
      />
    </Watermark>
  )
}
