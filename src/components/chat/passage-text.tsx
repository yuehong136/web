import { useTranslation } from 'react-i18next'
import { HighlightText } from '@/components/knowledge/HighlightText'
import { SafeHtml } from '@/components/ui/safe-html'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import { markedChunkHtml } from './reference-highlight'
import { CHUNK_CONTENT_PURIFY_OPTIONS } from './reference-meta'
import '@/styles/typography.css'

/** A cited passage as it was saved with the answer. */
export function PassageText({ chunk }: { chunk: ReferenceChunk }) {
  const { t } = useTranslation()
  const content = chunk.content ?? ''
  // Matched words, when the search engine reported them.
  const marked = markedChunkHtml(chunk)
  if (content.includes('<'))
    return (
      <SafeHtml
        className="prose prose-sm max-w-none overflow-x-auto break-words text-fg"
        html={content}
        options={CHUNK_CONTENT_PURIFY_OPTIONS}
      />
    )
  return marked ? (
    <HighlightText
      html={marked}
      className="text-sm leading-relaxed break-words text-fg"
    />
  ) : (
    <p className="text-sm leading-relaxed break-words whitespace-pre-wrap text-fg">
      {content || t('sources.noContent')}
    </p>
  )
}
