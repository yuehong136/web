import * as React from 'react'
import { MermaidDiagram } from './mermaid-diagram'
import type { ComponentProps, XMarkdownProps } from '@ant-design/x-markdown'
import type { MarkedExtension } from 'marked'
import markedCjkFriendly from 'marked-cjk-friendly'
import { createChatLatexExtensions } from './latex-extension'
import {
  MemoizedMarkdownArtifactImage,
  MemoizedMarkdownArtifactLink,
} from './MarkdownArtifact'
import { CodeBlock } from './CodeBlock'
import { MarkdownTable } from './markdown-table'
import { useResolvedAppearance, useThemeScope } from '@/themes'
import { getTokenValue } from '@/lib/design-tokens'

export type MarkdownStreamingOptions = Exclude<
  XMarkdownProps['streaming'],
  boolean | undefined
>

export type MarkdownComponents = Record<
  string,
  React.ComponentType<ComponentProps>
>

/**
 * Extract plain text from React children (may be string, element tree, or mixed).
 * CodeBlock and MermaidDiagram expect a `string` child.
 */
function extractText(children: React.ReactNode): string {
  if (typeof children === 'string') return children
  if (typeof children === 'number') return String(children)
  if (Array.isArray(children)) return children.map(extractText).join('')
  if (React.isValidElement(children)) {
    return extractText(
      (children.props as Record<string, unknown>).children as React.ReactNode,
    )
  }
  return ''
}

/**
 * Parse language string from className like "language-python" → "python"
 */
function parseLang(className?: string): string {
  if (!className) return ''
  const match = className.match(/language-(\S+)/)
  return match?.[1] || ''
}

function normalizeMermaidSource(source: string): string {
  if (!source) return ''

  const normalizedPunctuation = source
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")

  return normalizedPunctuation
    .split('\n')
    .map((line) => {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('%%')) return line

      if (/^subgraph\s+/i.test(trimmed)) {
        return line.replace(/^(\s*subgraph)\s+["'](.+?)["']\s*$/i, '$1 $2')
      }

      const normalizedEdgeLabel = line.replace(
        /((?:-->|==>|-.->|---|<--|<->|<-->|o-->|x-->|--o|--x)\s*)([A-Za-z][\w-]*)\s+\[/g,
        '$1$2[',
      )

      return normalizedEdgeLabel.replace(/^(\s*[A-Za-z][\w-]*)\s+\[/, '$1[')
    })
    .join('\n')
}

const mermaidValidationCache = new Map<string, boolean>()
let mermaidValidatorPromise: Promise<{
  parse: (
    text: string,
    options?: { suppressErrors?: boolean },
  ) => Promise<boolean | unknown>
  initialize: (config: Record<string, unknown>) => void
}> | null = null

async function validateMermaidSource(source: string): Promise<boolean> {
  const cached = mermaidValidationCache.get(source)
  if (cached !== undefined) return cached

  try {
    if (!mermaidValidatorPromise) {
      mermaidValidatorPromise = import('mermaid').then((module) => {
        const mermaid = module.default
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: 'default',
          fontFamily: 'monospace',
        })
        return mermaid
      })
    }

    const mermaid = await mermaidValidatorPromise
    const parsed = await mermaid.parse(source, { suppressErrors: true })
    const isValid = parsed !== false
    mermaidValidationCache.set(source, isValid)
    return isValid
  } catch {
    mermaidValidationCache.set(source, false)
    return false
  }
}

const SafeMermaid: React.FC<{
  code: string
  streamStatus: ComponentProps['streamStatus']
}> = ({ code, streamStatus }) => {
  const rootAppearance = useResolvedAppearance()
  const scope = useThemeScope()
  const appearance = scope?.appearance ?? rootAppearance
  const diagramConfig = React.useMemo(
    () => ({
      startOnLoad: false,
      securityLevel: 'strict' as const,
      theme: 'base' as const,
      themeVariables: {
        darkMode: appearance.resolvedMode === 'dark',
        // What the diagram sits on; edge labels are filled with it.
        background: getTokenValue(
          'surface',
          appearance.resolvedMode,
          appearance.preset,
        ),
        primaryColor: getTokenValue(
          'raised',
          appearance.resolvedMode,
          appearance.preset,
        ),
        primaryTextColor: getTokenValue(
          'fg',
          appearance.resolvedMode,
          appearance.preset,
        ),
        primaryBorderColor: getTokenValue(
          'line',
          appearance.resolvedMode,
          appearance.preset,
        ),
        lineColor: getTokenValue(
          'fg-muted',
          appearance.resolvedMode,
          appearance.preset,
        ),
        fontSize: `${14 * appearance.textScale}px`,
      },
    }),
    [appearance.resolvedMode, appearance.preset, appearance.textScale],
  )
  const normalizedCode = React.useMemo(
    () => normalizeMermaidSource(code),
    [code],
  )
  const [validation, setValidation] = React.useState<{
    code: string
    valid: boolean
  } | null>(null)
  const cached = mermaidValidationCache.get(normalizedCode)
  const canRenderMermaid =
    streamStatus === 'loading' ||
    (cached ?? (validation?.code === normalizedCode ? validation.valid : true))

  React.useEffect(() => {
    if (cached !== undefined || streamStatus === 'loading') return
    let cancelled = false
    void validateMermaidSource(normalizedCode).then((isValid) => {
      if (!cancelled) {
        setValidation({ code: normalizedCode, valid: isValid })
      }
    })

    return () => {
      cancelled = true
    }
  }, [cached, normalizedCode, streamStatus])

  if (!canRenderMermaid) {
    return <CodeBlock code={normalizedCode} language="mermaid" />
  }

  return (
    <MermaidDiagram
      code={normalizedCode}
      config={diagramConfig}
      streaming={streamStatus === 'loading'}
    />
  )
}

/**
 * Custom code component for XMarkdown.
 *
 * XMarkdown passes `block: true` for fenced code blocks (```lang),
 * and `block: false/undefined` for inline code (`code`).
 *
 * For block code:
 *   - language "mermaid" → renders interactive Mermaid diagram
 *   - other languages → renders CodeBlock (Shiki) with syntax highlighting
 * For inline code:
 *   - renders styled <code> tag
 */
const MarkdownCode: React.FC<ComponentProps> = ({
  block,
  className,
  children,
  domNode: _domNode,
  lang: markdownLang,
  streamStatus = 'done',
  ...rest
}) => {
  if (!block) {
    return (
      <code
        className="rounded border border-[var(--color-line-subtle)] bg-[var(--color-fill-muted)] px-1.5 py-0.5 font-mono text-sm text-[var(--color-fg)]"
        {...rest}
      >
        {children}
      </code>
    )
  }

  const lang = markdownLang || parseLang(className)
  const code = extractText(children)

  if (lang === 'mermaid') {
    return <SafeMermaid code={code} streamStatus={streamStatus} />
  }

  return (
    <CodeBlock
      code={code}
      language={lang}
      streaming={streamStatus === 'loading'}
    />
  )
}

/**
 * Transparent pre wrapper.
 *
 * XMarkdown renders fenced code as <pre><code ...>...</code></pre>.
 * Since CodeBlock and Mermaid render their own containers,
 * we strip the <pre> wrapper to avoid double-wrapping.
 */
const MarkdownPre: React.FC<ComponentProps> = ({ children }) => {
  return <>{children}</>
}

function getStreamingPendingText(domNode: ComponentProps['domNode']): string {
  const raw = (domNode as { attribs?: Record<string, string> })?.attribs?.[
    'data-raw'
  ]
  if (!raw) return ''
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

const IncompleteMarkdownToken: React.FC<ComponentProps> = ({ domNode }) => {
  const pendingText = getStreamingPendingText(domNode)
  if (!pendingText) return null

  return (
    <span className="whitespace-pre-wrap text-fg-subtle">{pendingText}</span>
  )
}

/**
 * Base components map for XMarkdown integration.
 * Merge with additional components (like `inline-citation` for references) when needed:
 *
 * ```tsx
 * <XMarkdown components={{ ...markdownCodeComponents, "inline-citation": CitationMarker }}>
 * ```
 */
export const markdownCodeComponents: MarkdownComponents = {
  pre: React.memo(MarkdownPre),
  code: React.memo(MarkdownCode),
  a: MemoizedMarkdownArtifactLink,
  img: MemoizedMarkdownArtifactImage,
  table: MarkdownTable,
}

/**
 * Components map with placeholders for the incomplete tokens streaming still
 * holds back (images, HTML, tables); emphasis, inline code, links and list
 * items render as finished text (`incompleteMarkdown: 'complete'`).
 */
export const markdownStreamingComponents: MarkdownComponents = {
  ...markdownCodeComponents,
  'incomplete-image': React.memo(IncompleteMarkdownToken),
  'incomplete-html': React.memo(IncompleteMarkdownToken),
  'incomplete-table': React.memo(IncompleteMarkdownToken),
}

export function mergeMarkdownComponents(
  components?: Partial<MarkdownComponents>,
): MarkdownComponents {
  if (!components || Object.keys(components).length === 0) {
    return markdownStreamingComponents
  }

  const merged: MarkdownComponents = {
    ...markdownStreamingComponents,
  }

  Object.entries(components).forEach(([name, Component]) => {
    if (Component) {
      merged[name] = Component
    }
  })

  return merged
}

export function useMarkdownComponents(
  components?: Partial<MarkdownComponents>,
): MarkdownComponents {
  return React.useMemo(() => mergeMarkdownComponents(components), [components])
}

/** The 2px caret at the end of streaming text (styled in app-chat-message.css). */
const StreamingCaret: React.FC = () => (
  <span className="chat-stream-caret" aria-hidden="true" />
)

// 稳定的引用，避免每次渲染都传入新对象，导致 XMarkdown 内部 renderer / effect 反复重建。
// Sentences fade in as they arrive (opacity only, so it stays with reduced
// motion), a 2px caret marks the end, half-written emphasis, inline code,
// links and list items render as finished text. BlockXMarkdown renders the
// document block by block, so the library's own split at headings
// (`incremental`) stays off.
const STREAMING_MARKDOWN_OPTIONS: MarkdownStreamingOptions = {
  hasNextChunk: true,
  enableAnimation: true,
  animationConfig: { splitBy: 'sentence', fadeDuration: 200 },
  tail: { component: StreamingCaret },
  incompleteMarkdown: 'complete',
}

const STATIC_MARKDOWN_OPTIONS: MarkdownStreamingOptions = {
  hasNextChunk: false,
}

export function getMarkdownStreamingOptions(
  isStreaming: boolean,
): MarkdownStreamingOptions {
  return isStreaming ? STREAMING_MARKDOWN_OPTIONS : STATIC_MARKDOWN_OPTIONS
}

/**
 * Marked.js config with Latex plugin for XMarkdown.
 * Enables inline ($...$) and block ($$...$$) LaTeX formula rendering via KaTeX.
 *
 * ```tsx
 * <XMarkdown config={markdownConfig} components={markdownCodeComponents}>
 * ```
 */
export const markdownConfig: MarkedExtension = {
  // Published XMarkdown 2.10.0 lacks the upstream CJK tokenizer. Keep code,
  // links, and TeX in the parser instead of rewriting streamed text.
  ...markedCjkFriendly(),
  breaks: true,
  extensions: createChatLatexExtensions(),
}
