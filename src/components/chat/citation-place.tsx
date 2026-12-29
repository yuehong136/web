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
import { toPlainText } from './reference-meta'

/** The page or slide a passage stands on, when parsing kept one. */
export const getCitationPage = (chunk: ReferenceChunk) =>
  getSourcePage(createSourceLocation(chunk), getFileType(chunk.document_name))

/** The heading a Markdown passage starts with. No other format keeps one. */
export function getPassageHeading({
  content,
  document_name,
}: ReferenceChunk): string | undefined {
  if (getFileType(document_name) !== 'md') return undefined
  const heading = content?.match(/^\s*#{1,6}[ \t]+(.+)/)?.[1]
  return (
    heading &&
    (toPlainText(
      heading
        .replace(/\s+#+\s*$/, '')
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1'),
    ).replace(/[*`]/g, '') ||
      undefined)
  )
}

/** Where a citation leads, after its number. A long name is cut, its page never is, and a
 * missing page is not made up. */
export function CitationPlace({ chunk }: { chunk: ReferenceChunk }) {
  const { t } = useTranslation()
  const page = getCitationPage(chunk)
  return (
    <span className="inline-flex min-w-0 items-baseline gap-space-xs ps-space-2xs">
      {/* A phone line has room for the page; the name is one press away. */}
      <span
        className={cn(
          'max-w-32 truncate font-normal',
          page !== undefined && 'max-md:hidden',
        )}
      >
        {getSourceTitle(chunk.document_name || t('sources.unknownDocument'))}
      </span>
      {page !== undefined && (
        <span className="shrink-0 font-normal">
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
  const numbered = (chunk: ReferenceChunk, references: ReferenceChunk[]) =>
    t('chat.aiWorkspace.sourceNumber', {
      number: getCitationNumber(chunk, references),
    })
  return {
    /** The number alone, to stand before the name as it does in a marker
     * that names the document. */
    number: (chunk: ReferenceChunk, references: ReferenceChunk[]) =>
      marks === 'number' ? undefined : getCitationNumber(chunk, references),
    /** What stands beside the name: the number its marker shows, or the page
     * where the name has a number of its own. */
    mark: (chunk: ReferenceChunk, references: ReferenceChunk[]) =>
      marks === 'number' ? numbered(chunk, references) : page(chunk),
    /** All that tells a cited passage from the next one, in words. */
    place: (chunk: ReferenceChunk, references: ReferenceChunk[]) =>
      [numbered(chunk, references), marks === 'place' && page(chunk)]
        .filter(Boolean)
        .join(' · '),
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
