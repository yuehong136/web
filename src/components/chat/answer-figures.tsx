import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  DocumentImage,
  DocumentImagePreviewProvider,
} from '@/components/knowledge/document-image'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import { useActiveCitation } from './chat-workspace-context'
import { useSourceWords } from './citation-place'
import { withTriggerFocus } from './use-return-focus'
import './answer-figures.css'

interface AnswerFiguresProps {
  /** Cited picture chunks, in the order they are cited. */
  chunks: ReferenceChunk[]
  /** Every chunk of the answer: citation numbers count through these. */
  references: ReferenceChunk[]
  /** Opens the evidence behind a picture. */
  onOpen: (chunk: ReferenceChunk) => void
}

/**
 * The pictures an answer cites. One is shown at reading width; several are a
 * strip to swipe or step through. A picture opens the viewer, its caption the
 * evidence.
 */
export function AnswerFigures({
  chunks,
  references,
  onOpen,
}: AnswerFiguresProps) {
  const pictures = chunks.map((chunk) => (
    <Picture
      key={chunk.image_id}
      chunk={chunk}
      references={references}
      onOpen={onOpen}
    />
  ))
  return (
    <DocumentImagePreviewProvider
      resetKey={chunks.map(({ image_id }) => image_id).join('|')}
    >
      {pictures.length > 1 ? (
        <Strip>{pictures}</Strip>
      ) : (
        <div className="answer-figures">{pictures}</div>
      )}
    </DocumentImagePreviewProvider>
  )
}

function Picture({
  chunk,
  references,
  onOpen,
}: {
  chunk: ReferenceChunk
  references: ReferenceChunk[]
  onOpen: (chunk: ReferenceChunk) => void
}) {
  const { t } = useTranslation()
  const active = useActiveCitation() === chunk
  const name = chunk.document_name || t('sources.unknownDocument')
  const words = useSourceWords()
  const label = words.label(chunk, references)
  const mark = [words.number(chunk, references), words.mark(chunk, references)]
    .filter(Boolean)
    .join(' · ')
  return (
    <figure className="answer-figure">
      <div className="answer-figure-frame">
        <DocumentImage
          source={
            chunk.image_id ? { kind: 'dataset', imageId: chunk.image_id } : null
          }
          alt={label}
          preview
        />
      </div>
      <figcaption>
        <button
          type="button"
          aria-current={active || undefined}
          aria-label={`${t('chat.citation.viewInPanel')} · ${label}`}
          title={name}
          onClick={withTriggerFocus(() => onOpen(chunk))}
        >
          <span className="answer-figure-mark">{mark}</span>
          <span className="answer-figure-name">{name}</span>
        </button>
      </figcaption>
    </figure>
  )
}

const AT_START = { index: 0, start: true, end: true }

function Strip({ children }: { children: ReactNode[] }) {
  const { t } = useTranslation()
  const list = useRef<HTMLUListElement>(null)
  const [position, setPosition] = useState(AT_START)
  const measure = useCallback(() => {
    const element = list.current
    const [first, second] = element?.children ?? []
    if (!element || !first || !second) return
    const step =
      second.getBoundingClientRect().left - first.getBoundingClientRect().left
    const start = element.scrollLeft <= 1
    const end =
      element.scrollLeft + element.clientWidth >= element.scrollWidth - 1
    const index =
      end && !start
        ? element.children.length - 1
        : Math.round(element.scrollLeft / step) || 0
    setPosition((current) =>
      current.index === index && current.start === start && current.end === end
        ? current
        : { index, start, end },
    )
  }, [])
  useLayoutEffect(() => {
    measure()
    if (!list.current || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(list.current)
    return () => observer.disconnect()
  }, [measure])
  const go = (direction: 1 | -1) => {
    const item = list.current?.firstElementChild
    // Smooth through the stylesheet, which follows the motion setting.
    if (item) list.current?.scrollBy({ left: direction * item.clientWidth })
  }
  return (
    <section
      className="answer-figures"
      aria-label={t('chat.figures.label', { count: children.length })}
    >
      <ul
        ref={list}
        className="answer-figure-strip scrollbar-none"
        onScroll={measure}
      >
        {children.map((child, index) => (
          <li key={index}>{child}</li>
        ))}
      </ul>
      {!(position.start && position.end) && (
        <>
          <button
            type="button"
            className="answer-figure-arrow"
            data-side="start"
            aria-label={t('chat.figures.previous')}
            aria-disabled={position.start || undefined}
            onClick={() => go(-1)}
          >
            <ChevronLeft aria-hidden="true" />
          </button>
          <button
            type="button"
            className="answer-figure-arrow"
            data-side="end"
            aria-label={t('chat.figures.next')}
            aria-disabled={position.end || undefined}
            onClick={() => go(1)}
          >
            <ChevronRight aria-hidden="true" />
          </button>
          <div className="answer-figure-dots" aria-hidden="true">
            {children.map((_, index) => (
              <span
                key={index}
                data-current={index === position.index || undefined}
              />
            ))}
          </div>
        </>
      )}
    </section>
  )
}
