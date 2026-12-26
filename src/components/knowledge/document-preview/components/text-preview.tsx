import { memo, useRef, type FC, type ReactNode } from 'react'
import XMarkdown, {
  type ComponentProps,
  type XMarkdownProps,
} from '@ant-design/x-markdown'
import { useTranslation } from 'react-i18next'
import { findQuote, indexText } from '@/lib/knowledge/quote-anchor'
import type { SourceLocation } from '@/lib/knowledge/source-location'
import type { OnLocate } from '../types'
import { PassageBar } from './passage-controls'
import { areaOf, scrollTarget, scrollToPlace } from './passage-places'
import { ErrorState } from './preview-state'
import { useRenderedPassage } from './use-passage'
import '@/styles/typography.css'

/**
 * Links and images keep relative targets and http(s)/mailto URLs; any other
 * scheme (javascript:, data:, vbscript:…) is dropped, as react-markdown's
 * default URL transform did.
 */
export function safeMarkdownUrl(value?: string): string | undefined {
  if (!value) return undefined
  const colon = value.indexOf(':')
  const relative =
    colon === -1 ||
    [value.indexOf('/'), value.indexOf('?'), value.indexOf('#')].some(
      (index) => index !== -1 && index < colon,
    )
  return relative || /^(https?|mailto):/i.test(value) ? value : undefined
}

const PreviewLink = ({
  href,
  title,
  children,
}: ComponentProps<{ href?: string; title?: string; children?: ReactNode }>) => {
  const target = safeMarkdownUrl(href)
  const external = target ? /^https?:/i.test(target) : false
  return (
    <a
      href={target}
      title={title}
      target={external ? '_blank' : undefined}
      rel={external ? 'noopener noreferrer' : undefined}
    >
      {children}
    </a>
  )
}

const PreviewImage = ({
  src,
  alt,
  title,
}: ComponentProps<{ src?: string; alt?: string; title?: string }>) => {
  const target = safeMarkdownUrl(src)
  return target ? (
    <img src={target} alt={alt ?? ''} title={title} loading="lazy" />
  ) : null
}

const COMPONENTS = { a: PreviewLink, img: PreviewImage }
const STATIC = { hasNextChunk: false }
// Document previews keep TeX literal (chat math belongs to the chat pipeline)
// and turn single newlines into breaks, as remark-breaks did.
const PREVIEW_CONFIG: XMarkdownProps['config'] = { gfm: true, breaks: true }

interface TextPreviewProps {
  content?: string
  sourceUrl: string
  location?: SourceLocation
  onLocate?: OnLocate
}

// The document does not render again while the reader steps through a passage.
const Markdown = memo(({ content }: { content: string }) => (
  <XMarkdown
    components={COMPONENTS}
    config={PREVIEW_CONFIG}
    streaming={STATIC}
    escapeRawHtml
  >
    {content}
  </XMarkdown>
))

const TextContent: FC<TextPreviewProps & { kind: 'txt' | 'md' }> = ({
  content,
  sourceUrl,
  kind,
  location,
  onLocate,
}) => {
  const { t } = useTranslation()
  const scroller = useRef<HTMLDivElement>(null)
  const passage = useRenderedPassage({
    location,
    onLocate,
    frame: scroller,
    rendered: content,
    find: ({ text }) => {
      if (!scroller.current) return []
      const index = indexText(scroller.current)
      return findQuote(index.text, text).map(index.toRanges)
    },
    reveal: (places, animate) => {
      const area = areaOf(places)
      if (scroller.current && area)
        scrollToPlace(
          scroller.current,
          scrollTarget(scroller.current, area),
          animate,
        )
    },
  })

  if (content === undefined) {
    return (
      <ErrorState
        fileKind={kind}
        title={
          kind === 'md'
            ? t('knowledge.preview.documentLoadFailed')
            : t('knowledge.preview.fileLoadFailed')
        }
        message={t('knowledge.preview.loadFailed')}
        url={sourceUrl}
      />
    )
  }

  return (
    <div className="flex h-full w-full flex-col">
      <PassageBar
        index={passage.index}
        count={passage.count}
        onGo={passage.go}
      />
      {kind === 'md' ? (
        <div
          ref={scroller}
          className="scroll-area min-h-0 flex-1 overflow-auto bg-surface px-space-lg py-space-lg"
        >
          <div className="prose prose-sm mx-auto max-w-3xl">
            {/* Raw HTML in the file is shown as text, never parsed. */}
            <Markdown content={content} />
          </div>
        </div>
      ) : (
        <div
          ref={scroller}
          className="scroll-area min-h-0 flex-1 overflow-auto bg-surface p-space-base"
        >
          <pre className="font-mono text-sm leading-relaxed break-words whitespace-pre-wrap text-fg-muted">
            {content}
          </pre>
        </div>
      )}
    </div>
  )
}

const TxtPreviewInner: FC<TextPreviewProps> = (props) => (
  <TextContent {...props} kind="txt" />
)

const MdPreviewInner: FC<TextPreviewProps> = (props) => (
  <TextContent {...props} kind="md" />
)

export const TxtPreview = memo(TxtPreviewInner)
export const MdPreview = memo(MdPreviewInner)
