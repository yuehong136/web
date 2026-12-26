import { useMemo } from 'react'
import { splitQuote } from '@/lib/chat/quoted-question'

/** A question as it was sent: the passage it is about, then the question. */
export function QuestionText({ content }: { content: string }) {
  const { quote, question } = useMemo(() => splitQuote(content), [content])
  if (!quote) return content
  return (
    <>
      <blockquote
        title={quote}
        className="mb-space-xs border-l-2 border-line-strong pl-space-sm text-sm text-fg-muted"
      >
        <p className="line-clamp-3 wrap-anywhere">{quote}</p>
      </blockquote>
      {question}
    </>
  )
}
