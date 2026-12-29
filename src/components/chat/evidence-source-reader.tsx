import { useMemo, type ReactNode } from 'react'
import { ExternalLink, FileSearch } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  DocumentImage,
  DocumentImagePreviewProvider,
} from '@/components/knowledge/document-image'
import { DocumentPreview } from '@/components/knowledge/document-preview'
import { Button } from '@/components/ui/button'
import { Watermark } from '@/components/ui/watermark'
import { usePreviewResource } from '@/hooks/use-preview-resource'
import { previewErrorMessageKey } from '@/lib/knowledge/preview-error'
import { createSourceLocation } from '@/lib/knowledge/source-location'
import { useTypedTranslation } from '@/locales/use-typed-translation'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import { CitationPager } from './citation-pager'
import { isCitedChunk } from './citation-utils'
import { getPassageHeading, useSourceWords } from './citation-place'
import { PassageText } from './passage-text'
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
  /** Shows the passage with its scores and the other chunks instead. */
  onDetails: () => void
  /** Limits the next questions to this document. */
  onAskDocument?: (chunk: ReferenceChunk) => void
}

/** The document a citation came from, opened at the cited passage. Paging
 * through the citations moves it along, within a document and between them. */
export function EvidenceSourceReader({
  chunk,
  references,
  cited,
  onSelectChunk,
  onDetails,
  onAskDocument,
}: EvidenceSourceReaderProps) {
  const { t } = useTranslation()
  const { t: tw } = useTypedTranslation('chat.aiWorkspace')
  const sequence = cited?.length ? cited : references
  const position = sequence.indexOf(chunk)
  const original = getOriginalSource(chunk)
  const link = original && getOriginalSourceLink(original)
  const isCited = isCitedChunk(chunk, cited)
  const words = useSourceWords()
  const where = [
    isCited === false && tw('notCited'),
    // An uncited chunk has a number too, but no marker that shows it.
    isCited ? words.place(chunk, references) : words.mark(chunk, references),
    getPassageHeading(chunk),
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <div className="evidence-reader">
      <header className="evidence-reader-head">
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
          {where && <p className="truncate text-xs text-fg-muted">{where}</p>}
        </div>
        <CitationPager
          position={position}
          count={sequence.length}
          onStep={(delta) => onSelectChunk(sequence[position + delta])}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          title={t('chat.citation.detailsHint')}
          data-source-details
          onClick={onDetails}
        >
          {t('chat.citation.details')}
        </Button>
      </header>
      {original?.kind === 'document' ? (
        <>
          <PassagePicture chunk={chunk} />
          <OriginalDocument
            source={original}
            chunk={chunk}
            fallback={<PassageText chunk={chunk} />}
            actions={
              <footer className="evidence-reader-foot">
                <Button asChild variant="outline" size="sm">
                  <a
                    href={link!.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={t(link!.hintKey)}
                  >
                    <ExternalLink aria-hidden className="size-icon-xs" />
                    {t('chat.citation.openDocument')}
                  </a>
                </Button>
                {onAskDocument && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-ask-document
                    onClick={() => onAskDocument(chunk)}
                  >
                    <FileSearch aria-hidden className="size-icon-xs" />
                    {t('chat.citation.askDocument')}
                  </Button>
                )}
              </footer>
            }
          />
        </>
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

/** A table or picture whose place on the page is not known, as parsing cut it
 * out of the page. With a known place the page itself shows it. */
function PassagePicture({ chunk }: { chunk: ReferenceChunk }) {
  const { t } = useTranslation()
  if (
    !chunk.image_id ||
    (chunk.doc_type !== 'table' && chunk.doc_type !== 'image') ||
    createSourceLocation(chunk).rects.length
  )
    return null
  return (
    <div className="evidence-reader-picture">
      <DocumentImagePreviewProvider resetKey={chunk.image_id}>
        <DocumentImage
          source={{ kind: 'dataset', imageId: chunk.image_id }}
          alt={t(`reference.docType.${chunk.doc_type}`)}
          preview
        />
      </DocumentImagePreviewProvider>
    </div>
  )
}

export interface OriginalDocumentProps {
  source: Extract<OriginalSource, { kind: 'document' }>
  /** The passage to open at; the document opens at its start without one. */
  chunk?: Pick<ReferenceChunk, 'id' | 'content' | 'positions'>
  /** Shown under the reason when the document cannot be opened. */
  fallback?: ReactNode
  /** What can be done with the document, left out once it is gone. */
  actions?: ReactNode
}

/** The original alone, for panels that have a header of their own. */
export function OriginalDocument({
  source,
  chunk,
  fallback,
  actions,
}: OriginalDocumentProps) {
  const { t } = useTranslation()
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
  const isGone = resource.kind === 'error' && resource.category === 'not-found'
  return (
    <>
      <Watermark
        content={watermark}
        fontSize={12}
        gap={[80, 80]}
        className="min-h-0 flex-1"
      >
        {fallback &&
        (resource.kind === 'error' || resource.kind === 'unsupported') ? (
          <div className="evidence-reader-saved" data-saved-passage>
            <div role="alert">
              <p className="font-medium text-fg">
                {t(
                  previewErrorMessageKey(
                    resource.kind === 'error'
                      ? resource.category
                      : 'unsupported',
                  ),
                )}
              </p>
              <p>{t('knowledge.preview.passage.saved')}</p>
            </div>
            {fallback}
          </div>
        ) : (
          <DocumentPreview
            resource={resource}
            docName={source.documentName}
            location={location}
            hideHeader
          />
        )}
      </Watermark>
      {!isGone && actions}
    </>
  )
}
