import { useCallback, useState } from 'react'
import { BookOpen, Check, Copy, ExternalLink } from 'lucide-react'
import { Watermark } from '@/components/ui/watermark'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { SafeHtml } from '@/components/ui/safe-html'
import { ReferenceDiagnostics } from '@/components/chat/reference-diagnostics'
import { ReferenceMetadataBadges } from '@/components/chat/reference-metadata-badges'
import {
  CHUNK_CONTENT_PURIFY_OPTIONS,
  getOriginalSource,
  getOriginalSourceLink,
  toPlainText,
} from '@/components/chat/reference-meta'
import { useTypedTranslation } from '@/locales/use-typed-translation'
import { cn, copyToClipboard } from '@/lib/utils'
import { toast } from '@/lib/toast'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import { getCitationNumber, isCitedChunk } from './citation-utils'
import { CitationPager } from './citation-pager'
import { EvidenceScoreBars } from './evidence-score'
import { EvidenceChunkRow } from './evidence-chunk-list'
import { SourceTile } from './source-tile'
import { useSourceWatermark } from './use-source-watermark'
import { HighlightText } from '@/components/knowledge/HighlightText'
import { markedChunkHtml } from '@/components/chat/reference-highlight'
import '@/styles/typography.css'

export interface EvidenceSourceDetailProps {
  chunk: ReferenceChunk
  references: ReferenceChunk[]
  cited?: ReferenceChunk[] | null
  onSelectChunk: (chunk: ReferenceChunk) => void
  /** Shows the document beside the answer instead of in a new tab. */
  onOpenOriginal?: () => void
  /** The reader is about to show interest in the original. */
  onOriginalIntent?: () => void
}

const PILL =
  'h-[var(--control-height-sm)] rounded-radius-full border-line px-space-base text-xs'

/** Read the passage before the retrieval scores. Follow the answer's
 * citation order rather than the backend's ranking. */
export function EvidenceSourceDetail({
  chunk,
  references,
  cited,
  onSelectChunk,
  onOpenOriginal,
  onOriginalIntent,
}: EvidenceSourceDetailProps) {
  const { t } = useTranslation()
  const { t: tw } = useTypedTranslation('chat.aiWorkspace')
  const [copied, setCopied] = useState<string | null>(null)
  const watermarkContent = useSourceWatermark()
  const content = chunk.content ?? ''
  // Matched words, when the search engine reported them.
  const marked = markedChunkHtml(chunk)
  const plain = toPlainText(content)
  const copy = useCallback(async () => {
    if (!plain) return
    try {
      await copyToClipboard(plain)
      setCopied(content)
      toast.success(t('sources.copied'))
    } catch {
      toast.error(t('sources.copyFailed'))
    }
  }, [content, plain, t])
  const number = getCitationNumber(chunk, references)
  const isCited = isCitedChunk(chunk, cited)
  const sequence = cited?.length ? cited : references
  const position = sequence.indexOf(chunk)
  const others = references.filter((item) => item !== chunk)
  const name = chunk.document_name || t('sources.unknownDocument')
  const original = getOriginalSource(chunk)
  const link = original && getOriginalSourceLink(original)
  const opensHere = Boolean(onOpenOriginal) && original?.kind === 'document'
  const where = [
    isCited
      ? tw('sourceNumber', { number })
      : isCited === false && tw('notCited'),
    chunk.doc_type === 'table' || chunk.doc_type === 'image'
      ? t(`reference.docType.${chunk.doc_type}`)
      : null,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <div className="space-y-space-md" data-evidence-source={chunk.id}>
      <article
        className={cn(
          'space-y-space-base rounded-radius-xl border bg-raised p-space-base',
          isCited ? 'border-line-focus' : 'border-line',
        )}
      >
        <header className="flex min-w-0 items-start gap-space-sm">
          <SourceTile chunk={chunk} size="md" />
          <div className="min-w-0 flex-1">
            <h3
              className="text-sm font-medium text-fg [line-break:anywhere]"
              aria-live="polite"
              aria-atomic="true"
            >
              {name}
            </h3>
            <div className="flex flex-wrap items-center justify-between gap-x-space-xs">
              <p className="text-xs text-fg-muted">{where}</p>
              <CitationPager
                position={position}
                count={sequence.length}
                onStep={(delta) => onSelectChunk(sequence[position + delta])}
              />
            </div>
          </div>
        </header>
        <Watermark content={watermarkContent} fontSize={12} gap={[80, 80]}>
          {content.includes('<') ? (
            <SafeHtml
              className="prose prose-sm max-w-none overflow-x-auto break-words text-fg"
              html={content}
              options={CHUNK_CONTENT_PURIFY_OPTIONS}
            />
          ) : marked ? (
            <HighlightText
              html={marked}
              className="text-sm leading-relaxed break-words text-fg"
            />
          ) : (
            <p className="text-sm leading-relaxed break-words whitespace-pre-wrap text-fg">
              {content || t('sources.noContent')}
            </p>
          )}
        </Watermark>
        <div className="flex flex-wrap items-center gap-space-sm">
          {opensHere && (
            <Button
              size="sm"
              variant="outline"
              className={PILL}
              data-open-original
              onClick={onOpenOriginal}
              onPointerEnter={onOriginalIntent}
              onFocus={onOriginalIntent}
            >
              <BookOpen aria-hidden className="size-icon-xs" />
              {t('sources.viewDocument')}
            </Button>
          )}
          {link ? (
            <Button
              asChild
              variant="outline"
              size={opensHere ? 'icon-sm' : 'sm'}
              className={opensHere ? 'rounded-radius-full' : PILL}
            >
              <a
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                title={t(link.hintKey)}
                aria-label={opensHere ? t(link.hintKey) : undefined}
              >
                <ExternalLink aria-hidden className="size-icon-xs" />
                {!opensHere && t(link.labelKey)}
              </a>
            </Button>
          ) : (
            <p className="text-xs text-fg-subtle">{tw('noOriginal')}</p>
          )}
          <Button
            size="sm"
            variant="outline"
            className={PILL}
            disabled={!plain}
            onClick={() => void copy()}
          >
            {copied === content ? (
              <Check aria-hidden className="size-icon-xs" />
            ) : (
              <Copy aria-hidden className="size-icon-xs" />
            )}
            {copied === content ? t('sources.copied') : t('sources.copy')}
          </Button>
        </div>
        <ReferenceMetadataBadges metadata={chunk.document_metadata} />
        <section
          aria-label={tw('scores')}
          className="border-t border-line-subtle pt-space-base"
        >
          <EvidenceScoreBars chunk={chunk} />
        </section>
      </article>
      <details className="group rounded-radius-lg border border-line-subtle px-space-base py-space-sm">
        <summary className="cursor-pointer text-xs font-medium text-fg-muted">
          {tw('technicalDetails')}
        </summary>
        <div className="mt-space-base">
          <ReferenceDiagnostics chunk={chunk} />
        </div>
      </details>
      {others.length > 0 && (
        <section className="space-y-space-xs">
          <h3 className="px-space-2xs text-xs text-fg-subtle">
            {tw('otherChunks')}
          </h3>
          <ul className="space-y-space-2xs">
            {others.map((item) => (
              <li key={`${item.dataset_id ?? ''}:${item.id}`}>
                <EvidenceChunkRow
                  chunk={item}
                  references={references}
                  cited={isCitedChunk(item, cited)}
                  onSelect={onSelectChunk}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
