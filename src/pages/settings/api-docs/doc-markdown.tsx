import { lazy, memo, Suspense, type ReactNode } from 'react'
import type { ComponentProps } from '@ant-design/x-markdown'
import { cn } from '@/lib/utils'
import '@/styles/typography.css'

const XMarkdown = lazy(() => import('@ant-design/x-markdown'))

// A horizontal rule, a fenced example and an incomplete header are prose.
export function descriptionBody(text: string): string {
  if (!/^\uFEFF?---[ \t]*\r?\n/.test(text)) return text
  const lines = text.split(/\r?\n/)
  const end = lines.findIndex((line, i) => i > 0 && /^---[ \t]*$/.test(line))
  if (end < 0) return text
  const first = lines
    .slice(1, end)
    .find((line) => line.trim() && !line.trimStart().startsWith('#'))
  if (!first || !/^[\w.-]+:(?:\s|$)/.test(first)) return text
  return lines.slice(end + 1).join('\n')
}

const SAFE_LINK = /^(https?:|mailto:)/i

/** Spec links open in a new tab and only for http(s)/mailto targets. */
const DocLink = ({
  href,
  children,
}: ComponentProps<{ href?: string; children?: ReactNode }>) =>
  href && SAFE_LINK.test(href) ? (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-accent-fg underline underline-offset-2"
    >
      {children}
    </a>
  ) : (
    <span>{children}</span>
  )

const COMPONENTS = { a: DocLink }
const STATIC = { hasNextChunk: false }

/**
 * API descriptions rendered by the shared x-markdown renderer. Raw HTML in
 * the spec is shown as text, never parsed.
 */
export const DocMarkdown = memo(function DocMarkdown({
  content,
  className,
}: {
  content: string
  className?: string
}) {
  const body = descriptionBody(content)
  if (!body) return null
  return (
    <Suspense
      fallback={
        <p
          className={cn('text-sm whitespace-pre-wrap text-fg-muted', className)}
        >
          {body}
        </p>
      }
    >
      <XMarkdown
        className={cn('text-sm text-fg-muted', className)}
        components={COMPONENTS}
        streaming={STATIC}
        escapeRawHtml
      >
        {body}
      </XMarkdown>
    </Suspense>
  )
})
