import { Suspense, lazy } from 'react'
const StreamingXMarkdown = lazy(() =>
  import('@/components/chat/streaming-x-markdown').then(
    ({ StreamingXMarkdown }) => ({ default: StreamingXMarkdown }),
  ),
)
// Compiled sources can contain arbitrary markdown. Don't fetch embedded media or open untrusted article links.
export function Markdown({ text }: { text: string }) {
  return (
    <Suspense fallback={<pre className="whitespace-pre-wrap">{text}</pre>}>
      <StreamingXMarkdown
        content={text}
        isStreaming={false}
        escapeRawHtml
        className="markdown-content text-sm break-words"
        components={{
          a: ({ children }) => <span>{children}</span>,
          img: ({ alt }) => <span>{typeof alt === 'string' ? alt : null}</span>,
        }}
      />
    </Suspense>
  )
}
