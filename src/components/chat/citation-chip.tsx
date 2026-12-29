import { useContext, useState, type ReactNode } from 'react'
import { CHUNK_CONTENT_PURIFY } from '@/components/knowledge/chunk-content'
import { Copy, ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  InlineCitation,
  useInlineCitationActions,
} from '@/components/patterns/chat/inline-citation'
import {
  DocumentImageAccess,
  useDocumentImage,
} from '@/hooks/use-document-image'
import { useScrollableRegion } from '@/hooks/use-scrollable-region'
import { SafeHtml } from '@/components/ui/safe-html'
import {
  formatRetrievalScore,
  readRetrievalScore,
} from '@/lib/knowledge/retrieval-score'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import { getChunkByRefId } from '@/utils/reference-utils'
import { ReferenceMetadataBadges } from './reference-metadata-badges'
import {
  getOriginalSource,
  getOriginalSourceLink,
  toPlainText,
} from './reference-meta'
import { getCitationNumber, parseCitationIds } from './citation-utils'
import { CitationPlace, useSourceWords } from './citation-place'
import { CitationPager } from './citation-pager'
import { SourceTile } from './source-tile'
import {
  CitationMarks,
  ReaderReferenceContext,
  useActiveCitation,
  useChatWorkspace,
  type EvidenceView,
} from './chat-workspace-context'
import { ChunkExcerpt } from '@/components/chat/chunk-excerpt'

const ICON_BUTTON =
  'inline-flex size-8 pointer-coarse:size-9 shrink-0 items-center justify-center rounded-radius-md text-fg-muted transition-colors hover:bg-fill-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-line-focus disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none'

export interface CitationActions {
  /** Open the chunk in the evidence panel (or the caller's detail sheet). A
   * press on the marker leads to the original, the card to the details. */
  onViewDetail?: (chunk: ReferenceChunk, view?: EvidenceView) => void
  onCopy?: (text: string) => void
}

interface CitationCardProps extends CitationActions {
  chunk: ReferenceChunk
  references: ReferenceChunk[]
  position: number
  count: number
  onStep: (delta: number) => void
  /** A press on the marker already opens the source beside the answer. */
  opensBeside: boolean
}

/** The passage as it looks on its page. Its room is kept while it loads, so
 * the card does not grow under the pointer; the text below says the same. */
function PassageCrop({ imageId }: { imageId: string }) {
  const image = useDocumentImage({ kind: 'dataset', imageId })
  if (!image.objectUrl && !image.isLoading) return null
  return (
    <div
      className="h-24 shrink-0 overflow-hidden rounded-radius-md border border-line-subtle bg-sunken"
      data-citation-crop
    >
      {image.objectUrl && (
        <img
          src={image.objectUrl}
          alt=""
          className="size-full object-contain"
        />
      )}
    </div>
  )
}

/** The hover preview: file, title, score, passage, where it sits, and the way to the panel. */
function CitationCard({
  chunk,
  references,
  position,
  count,
  onStep,
  opensBeside,
  onCopy,
  onViewDetail,
}: CitationCardProps) {
  const { t, i18n } = useTranslation()
  const { pin, openDetail } = useInlineCitationActions()
  const name = chunk.document_name || t('sources.unknownDocument')
  const score = readRetrievalScore(chunk.similarity)
  const original = getOriginalSource(chunk)
  const accountAccess = useContext(DocumentImageAccess)
  const link =
    original &&
    (original.kind === 'web' || accountAccess !== false) &&
    getOriginalSourceLink(original)
  const isTable =
    chunk.doc_type === 'table' && Boolean(chunk.content?.includes('<table'))
  const words = useSourceWords()
  const location = [
    words.place(chunk, references),
    chunk.doc_type === 'table' || chunk.doc_type === 'image'
      ? t(`reference.docType.${chunk.doc_type}`)
      : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const text = toPlainText(chunk.content)
  const region = useScrollableRegion<HTMLDivElement>(name, chunk)
  return (
    <div
      className="flex min-h-0 min-w-0 flex-col gap-space-sm"
      data-citation-card={chunk.id}
    >
      <div className="flex min-w-0 shrink-0 items-start gap-space-sm pe-8">
        <SourceTile chunk={chunk} size="sm" className="mt-space-2xs" />
        <div className="min-w-0 flex-1">
          <span
            className="line-clamp-3 text-sm leading-snug font-medium text-fg [line-break:anywhere]"
            aria-live={count > 1 ? 'polite' : undefined}
            title={name}
          >
            {name}
          </span>
          <div className="mt-space-2xs flex flex-wrap items-baseline gap-x-space-sm text-xs text-fg-muted">
            <span>{location}</span>
            {score !== null && (
              <span className="text-fg-subtle tabular-nums">
                {t('chat.citation.relevance')}{' '}
                {formatRetrievalScore(
                  score,
                  i18n.resolvedLanguage ?? i18n.language,
                )}
              </span>
            )}
          </div>
        </div>
      </div>
      {chunk.image_id && accountAccess !== false && (
        <PassageCrop key={chunk.image_id} imageId={chunk.image_id} />
      )}
      <div
        key={chunk.id}
        {...region}
        className="min-h-8 overflow-auto overscroll-contain rounded-radius-sm focus-ring"
      >
        {isTable ? (
          <SafeHtml
            className="chunk-content rounded-radius-md bg-sunken p-space-sm text-xs text-fg"
            html={chunk.content || ''}
            options={CHUNK_CONTENT_PURIFY}
          />
        ) : (
          <ChunkExcerpt
            chunk={chunk}
            max={200}
            className="m-0 line-clamp-5 text-sm leading-relaxed text-fg"
            empty={t('sources.noContent')}
          />
        )}
        <ReferenceMetadataBadges metadata={chunk.document_metadata} />
      </div>
      {(count > 1 || (onCopy && text) || link || onViewDetail) && (
        <div className="-mx-space-base -mb-space-base flex shrink-0 flex-wrap items-center justify-between gap-space-xs border-t border-line-subtle bg-overlay px-space-sm py-space-xs text-xs">
          <CitationPager
            position={position}
            count={count}
            onStep={(delta) => {
              pin(delta > 0 ? 'next' : 'previous')
              onStep(delta)
            }}
          />
          <div className="ms-auto flex flex-wrap items-center">
            {onCopy && text && (
              <button
                type="button"
                data-citation-action="copy"
                className={ICON_BUTTON}
                aria-label={t('sources.copy')}
                title={t('sources.copy')}
                onClick={() => {
                  pin('copy')
                  onCopy(text)
                }}
              >
                <Copy aria-hidden className="size-icon-sm" />
              </button>
            )}
            {link && (
              <a
                className={ICON_BUTTON}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t(link.labelKey)}
                title={t(link.hintKey)}
              >
                <ExternalLink aria-hidden className="size-icon-sm" />
              </a>
            )}
            {onViewDetail && (
              <button
                type="button"
                data-reference-details
                className="min-h-8 rounded-radius-md px-space-sm font-medium text-accent-fg hover:bg-fill-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-line-focus pointer-coarse:min-h-9"
                onClick={() => {
                  openDetail()
                  onViewDetail(chunk, 'sources')
                }}
              >
                {t(
                  opensBeside
                    ? 'chat.citation.details'
                    : 'chat.citation.viewInPanel',
                )}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export interface CitationChipProps extends CitationActions {
  /** The cited chunks, deduplicated, in citation order (at least one). */
  chunks: ReferenceChunk[]
  references: ReferenceChunk[]
}

/**
 * Numbers and names the document and page a statement rests on. Where a source can open
 * beside the text, one press does that; elsewhere it pins the preview card.
 */
export function CitationChip({
  chunks,
  references,
  onViewDetail,
  onCopy,
}: CitationChipProps) {
  const { t } = useTranslation()
  const [position, setPosition] = useState(0)
  const selected = useActiveCitation()
  const inspect = useContext(ReaderReferenceContext)
  const marks = useContext(CitationMarks)
  const workspace = useChatWorkspace()
  const words = useSourceWords()
  const first = chunks[0]
  const openBeside =
    inspect ?? (workspace?.prepareOriginal ? onViewDetail : undefined)
  const numbers = chunks.map((chunk) => getCitationNumber(chunk, references))
  const single = words.label(first, references)
  const label =
    chunks.length > 1
      ? t('chat.citation.groupLabel', {
          label: single,
          count: chunks.length - 1,
        })
      : single
  const index = Math.min(position, chunks.length - 1)
  return (
    <InlineCitation
      numbers={numbers}
      label={label}
      selected={selected && chunks.includes(selected)}
      text={marks === 'place' && <CitationPlace chunk={first} />}
      onOpen={openBeside && (() => openBeside(first))}
      onStart={() => {
        setPosition(0)
        workspace?.prepareOriginal?.()
      }}
    >
      <CitationCard
        chunk={chunks[index]}
        references={references}
        position={index}
        count={chunks.length}
        onStep={(delta) => setPosition(index + delta)}
        opensBeside={Boolean(openBeside)}
        onCopy={onCopy}
        onViewDetail={inspect ?? onViewDetail}
      />
    </InlineCitation>
  )
}

/**
 * The XMarkdown renderer for a single marker or a group of adjacent markers
 * becomes a chip. Ids no chunk answers to stay plain superscripts, numbered
 * like the chips (id + 1), so protocol text never shows and nothing points
 * at the wrong chunk.
 */
export function createCitationChipComponent(
  references: ReferenceChunk[],
  actions: CitationActions,
) {
  return function CitationMarker({ children }: { children?: ReactNode }) {
    const ids = parseCitationIds(String(children ?? ''))
    if (!ids) return <sup>{children}</sup>
    const chunks = [
      ...new Set(ids.flatMap((id) => getChunkByRefId(id, references) ?? [])),
    ]
    if (!chunks.length)
      return (
        <sup
          data-citation-number
          className="mx-space-2xs inline-flex h-icon-sm min-w-icon-sm items-center justify-center rounded-radius-sm bg-sunken px-space-xs font-mono text-xs font-medium text-fg-subtle"
        >
          {ids.map((id) => Number(id) + 1).join(',')}
        </sup>
      )
    return <CitationChip chunks={chunks} references={references} {...actions} />
  }
}
