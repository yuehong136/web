/**
 * The document's chunk method; activating it opens the chunk method dialog.
 */

import type { FC } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import type { Document } from '@/types/api'
import { DocumentParserType, parserFormId } from '@/types/document-parser'
import { preloadDocumentSettings } from './load'

const PARSERS = Object.values(DocumentParserType)

/** The chunk method's name; one this version does not know keeps its own. */
export function getParserLabel(t: TFunction, parserId?: string): string {
  if (!parserId) return t('knowledge.documents.defaultParser')
  const id = parserFormId(parserId)
  const parser = PARSERS.find((known) => known === id)
  return parser ? t(`knowledge.documents.parserNames.${parser}`) : id
}

export function useDocumentParserLabel(document: Document) {
  const { t } = useTranslation()
  return document.pipeline_id
    ? t('knowledge.documents.chunkMethodModal.pipelineLabel')
    : getParserLabel(t, document.parser_id)
}

interface ParserMethodCellProps {
  document: Document
  onShowChunkMethodModal: (doc: Document) => void
}

export const ParserMethodCell: FC<ParserMethodCellProps> = ({
  document,
  onShowChunkMethodModal,
}) => {
  const { t } = useTranslation()
  const parserLabel = useDocumentParserLabel(document)

  return (
    <button
      type="button"
      title={t('knowledge.documents.configureParser')}
      aria-label={t('knowledge.documents.configureParserFor', {
        name: document.name,
        parser: parserLabel,
      })}
      onPointerEnter={preloadDocumentSettings}
      onFocus={preloadDocumentSettings}
      onClick={() => onShowChunkMethodModal(document)}
      className="max-w-full truncate rounded-radius-sm text-left text-sm text-fg-muted outline-hidden hover:text-fg hover:underline focus-visible:ring-2 focus-visible:ring-line-focus"
    >
      {parserLabel}
    </button>
  )
}
