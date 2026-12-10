import {
  memo,
  useDeferredValue,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { useStreaming, type XMarkdownProps } from '@ant-design/x-markdown'
// The library's parser and renderer, which its package root does not export.
// The dependency is pinned to an exact version; block-x-markdown.test.tsx
// compares this component with the library's own on every run.
import { Parser, Renderer } from '@ant-design/x-markdown/es/XMarkdown/core'
import '@ant-design/x-markdown/es/XMarkdown/index.css'
import { cn } from '@/lib/utils'
import { createMarkdownBlockSplitter } from './markdown-blocks'

type Streaming = Exclude<XMarkdownProps['streaming'], boolean | undefined>

const TAIL = '<xmd-tail></xmd-tail>'
const CLOSING_TAGS = /^(?:\s|<\/[\w-]+>)*$/

/**
 * The caret marks the end of the answer. The parser hangs it on the last text
 * it finds, which is the paragraph above a code block or a table for as long
 * as that is being written; that paragraph is now another block. As in
 * Streamdown, which hides its caret while the last block is an open code
 * fence or a table, the caret is left out wherever it is not at the end.
 */
function tailAtEnd(html: string): string {
  const at = html.lastIndexOf(TAIL)
  const after = at + TAIL.length
  if (at === -1 || CLOSING_TAGS.test(html.slice(after))) return html
  return html.slice(0, at) + html.slice(after)
}

export interface BlockXMarkdownProps extends Pick<
  XMarkdownProps,
  | 'config'
  | 'components'
  | 'componentsProps'
  | 'paragraphTag'
  | 'openLinksInNewTab'
  | 'dompurifyConfig'
  | 'escapeRawHtml'
  | 'protectCustomTagNewlines'
  | 'disableCustomTagBlockMarkdown'
  | 'rootClassName'
> {
  content: string
  /** As for XMarkdown, without `typewriter`; `incremental` is not read. */
  streaming?: Streaming
  className?: string
  style?: CSSProperties
}

/**
 * XMarkdown with a streamed document rendered block by block. The library
 * memoises a streamed document per section and starts a section only at a
 * heading, so an answer without headings is parsed, sanitised and rendered
 * whole on every frame. Here each top-level block is its own memoised piece,
 * as in Streamdown (see `markdown-blocks.ts`), and a frame costs the blocks
 * at the end that are still changing.
 *
 * The blocks are siblings in the one root element: the DOM, and with it every
 * style that depends on first and last children, is that of the library's
 * own render. They stay when the stream ends, so finished code blocks and
 * diagrams are not mounted again. A document that never streamed is parsed
 * in one piece, as the library parses it. The one difference from the library
 * is the caret, which is shown only at the very end (see `tailAtEnd`).
 */
export const BlockXMarkdown = memo(function BlockXMarkdown({
  content,
  streaming,
  config,
  components,
  componentsProps,
  paragraphTag,
  openLinksInNewTab,
  dompurifyConfig,
  escapeRawHtml,
  protectCustomTagNewlines,
  disableCustomTagBlockMarkdown,
  rootClassName,
  className,
  style,
}: BlockXMarkdownProps) {
  const output = useStreaming(content, { streaming, components })
  // The end of a stream changes how every block is made: there is no caret
  // to hang and no sentence to fade in, so each block is parsed and rendered
  // once more (Streamdown does the same to drop its animation spans). For a
  // long answer that was one task of 40 to 80 ms as the last chunk landed.
  // Only the caret has to go at once, and that is the last block alone
  // (`injectTail`); the rest follows as a render that React may interrupt
  // and spread over frames. The text is never deferred: Streamdown took its
  // transition for block updates out again, because urgent updates beside it
  // could starve it (vercel/streamdown#550).
  const drawn = useDeferredValue(streaming)
  const tail = streaming?.hasNextChunk ? streaming.tail : undefined
  const drawnTail = drawn?.hasNextChunk ? drawn.tail : undefined
  const tailComponents = useMemo(() => {
    const tail = drawnTail
    if (!tail) return components
    const Tail = typeof tail === 'object' ? tail.component : undefined
    const text = (typeof tail === 'object' && tail.content) || '▋'
    const element = Tail ? (
      <Tail content={text} />
    ) : (
      <span className="xmd-tail">{text}</span>
    )
    return { ...components, 'xmd-tail': () => element }
  }, [components, drawnTail])
  const parser = useMemo(
    () =>
      new Parser({
        markedConfig: config,
        paragraphTag,
        openLinksInNewTab,
        components: tailComponents,
        protectCustomTagNewlines,
        disableCustomTagBlockMarkdown,
        escapeRawHtml,
      }),
    [
      config,
      paragraphTag,
      openLinksInNewTab,
      tailComponents,
      protectCustomTagNewlines,
      disableCustomTagBlockMarkdown,
      escapeRawHtml,
    ],
  )
  const enableAnimation = drawn?.enableAnimation
  const animationConfig = drawn?.animationConfig
  const renderer = useMemo(
    () =>
      new Renderer({
        components: tailComponents,
        componentsProps,
        dompurifyConfig,
        streaming: { enableAnimation, animationConfig },
      }),
    [
      tailComponents,
      componentsProps,
      dompurifyConfig,
      enableAnimation,
      animationConfig,
    ],
  )
  const live = Boolean(streaming?.hasNextChunk)
  const [streamed, setStreamed] = useState(live)
  if (live && !streamed) setStreamed(true)
  // The splitter keeps its last answer, which is what makes a longer text
  // cheap; with the same text it returns the same blocks.
  const split = useMemo(
    () => createMarkdownBlockSplitter(parser.markdownInstance),
    [parser],
  )
  const blocks = useMemo(
    () => (streamed ? split(output) : [output]),
    [output, split, streamed],
  )
  if (!output) return null
  return (
    <div className={cn('x-markdown', rootClassName, className)} style={style}>
      {blocks.map((block, index) => (
        <MarkdownBlock
          // Blocks are positional: block N is final once block N + 1 exists.
          key={index}
          content={block}
          parser={parser}
          renderer={renderer}
          // Hung only while its component is there to draw it.
          injectTail={Boolean(tail && drawnTail) && index === blocks.length - 1}
        />
      ))}
    </div>
  )
})

interface MarkdownBlockProps {
  content: string
  parser: Parser
  renderer: Renderer
  injectTail: boolean
}

/** Skipped entirely while its source, parser and renderer stay the same. */
const MarkdownBlock = memo(function MarkdownBlock({
  content,
  parser,
  renderer,
  injectTail,
}: MarkdownBlockProps): ReactNode {
  const html = useMemo(() => {
    const html = parser.parse(content, { injectTail })
    return injectTail ? tailAtEnd(html) : html
  }, [content, parser, injectTail])
  return useMemo(() => renderer.render(html), [html, renderer])
})
