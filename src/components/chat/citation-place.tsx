import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { getFileType } from '@/lib/knowledge/preview-resource'
import {
  createSourceLocation,
  getSourcePage,
} from '@/lib/knowledge/source-location'
import { cn } from '@/lib/utils'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import { CitationMarks } from './chat-workspace-context'
import { getCitationNumber, getSourceTitle } from './citation-utils'

/** The page or slide a passage stands on, when parsing kept one. */
export const getCitationPage = (chunk: ReferenceChunk) =>
  getSourcePage(createSourceLocation(chunk), getFileType(chunk.document_name))

/** Where a citation leads. A long name is cut, its page never is, and a
 * missing page is not made up. */
export function CitationPlace({ chunk }: { chunk: ReferenceChunk }) {
  const { t } = useTranslation()
  const page = getCitationPage(chunk)
  return (
    <span className="inline-flex min-w-0 items-baseline gap-space-xs">
      {/* A phone line has room for the page; the name is one press away. */}
      <span
        className={cn(
          'max-w-32 truncate',
          page !== undefined && 'max-md:hidden',
        )}
      >
        {getSourceTitle(chunk.document_name || t('sources.unknownDocument'))}
      </span>
      {page !== undefined && (
        <span className="shrink-0 font-medium">
          {t('chat.citation.page', { page })}
        </span>
      )}
    </span>
  )
}

/** The words for one source, wherever it is listed. */
export function useSourceWords() {
  const { t } = useTranslation()
  const marks = useContext(CitationMarks)
  const name = (chunk: ReferenceChunk) =>
    chunk.document_name || t('sources.unknownDocument')
  const page = (chunk: ReferenceChunk) => {
    const page = getCitationPage(chunk)
    return page === undefined ? undefined : t('chat.citation.page', { page })
  }
  return {
    /** What tells it from the next one: the number its marker shows, or the
     * page where markers name the document. */
    mark: (chunk: ReferenceChunk, references: ReferenceChunk[]) =>
      marks === 'number'
        ? t('chat.aiWorkspace.sourceNumber', {
            number: getCitationNumber(chunk, references),
          })
        : page(chunk),
    /** The full name of a control that opens it. */
    label: (chunk: ReferenceChunk, references: ReferenceChunk[]) =>
      [
        t('reference.marker.label', {
          index: getCitationNumber(chunk, references),
          name: name(chunk),
        }),
        page(chunk),
      ]
        .filter(Boolean)
        .join(' · '),
  }
}
