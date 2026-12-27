import { lazy, Suspense, useMemo } from 'react'
import type { XMarkdownProps } from '@ant-design/x-markdown'
import { Link, type To } from 'react-router-dom'
const StreamingXMarkdown = lazy(() =>
  import('@/components/chat/streaming-x-markdown').then(
    ({ StreamingXMarkdown }) => ({ default: StreamingXMarkdown }),
  ),
)
// Compiled sources can contain arbitrary markdown. Don't fetch embedded media or open untrusted article links.
export function Markdown({
  text,
  linkTo,
  className = 'markdown-content text-sm break-words',
}: {
  text: string
  /** Where a link inside the results goes. Every other link stays plain text. */
  linkTo?: (href: string) => To | null
  className?: string
}) {
  const components = useMemo<XMarkdownProps['components']>(
    () => ({
      a: ({ children, href }) => {
        const to = typeof href === 'string' ? linkTo?.(href) : null
        return to ? <Link to={to}>{children}</Link> : <span>{children}</span>
      },
      img: ({ alt }) => <span>{typeof alt === 'string' ? alt : null}</span>,
    }),
    [linkTo],
  )
  return (
    <Suspense fallback={<pre className="whitespace-pre-wrap">{text}</pre>}>
      <StreamingXMarkdown
        content={text}
        isStreaming={false}
        escapeRawHtml
        className={className}
        components={components}
      />
    </Suspense>
  )
}
