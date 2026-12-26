import { Suspense, lazy } from 'react'
import type { ArtifactItem } from '@/api/knowledge-compilation'
import { wikiLink } from './wiki-link'
const StreamingXMarkdown = lazy(() =>
  import('@/components/chat/streaming-x-markdown').then(
    ({ StreamingXMarkdown }) => ({ default: StreamingXMarkdown }),
  ),
)
// Compiled sources can contain arbitrary markdown. Don't fetch embedded media or open untrusted article links.
export function Markdown({
  text,
  dataset,
  onWiki,
}: {
  text: string
  dataset?: string
  onWiki?: (page: ArtifactItem) => void
}) {
  return (
    <Suspense fallback={<pre className="whitespace-pre-wrap">{text}</pre>}>
      <StreamingXMarkdown
        content={text}
        isStreaming={false}
        escapeRawHtml
        className="markdown-content text-sm break-words"
        components={{
          a: ({ children, href }) => {
            const target =
              dataset && typeof href === 'string'
                ? wikiLink(href, dataset)
                : null
            return target && onWiki ? (
              <button
                type="button"
                className="inline cursor-pointer rounded-radius-sm text-left text-accent-fg underline focus-ring"
                onClick={() => onWiki(target)}
              >
                {children}
              </button>
            ) : (
              <span>{children}</span>
            )
          },
          img: ({ alt }) => <span>{typeof alt === 'string' ? alt : null}</span>,
        }}
      />
    </Suspense>
  )
}
