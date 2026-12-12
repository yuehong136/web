import { memo, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Maximize2,
  WrapText,
} from 'lucide-react'
import { toast } from '@/lib/toast'
import { cn, copyToClipboard } from '@/lib/utils'
import { downloadTextFile } from '@/lib/download'
import { CodeHighlight } from '@/components/chat/code-highlight'
import {
  CodeBlock as CodeFrame,
  CodeBlockActions,
  CodeBlockHeader,
  CodeBlockTitle,
} from '@/components/ui/code-block'
import { MessageAction } from '@/components/patterns/chat/message'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import './code-block.css'
import { useResolvedAppearance, useThemeScope } from '@/themes'

export interface CodeBlockProps {
  /** 代码文本 */
  code: string
  /** 语言标识（如 ts、python、json），未知语言会降级为纯文本 */
  language?: string
  /** 是否显示顶部「语言标签 + 工具条」头部，默认显示 */
  showHeader?: boolean
  /** Tool errors keep their status when the result is opened. */
  variant?: 'default' | 'destructive'
  /** 流式输出时开启节流，降低高频高亮开销 */
  streaming?: boolean
  /** Longer code folds to this many lines until expanded; 0 never folds. */
  foldAfter?: number
  className?: string
}

// shadcn/ui CodeBlockCopyButton with the thread's labelled tooltip, local
// clipboard fallback and translated success announcement / failure feedback.
function CodeBlockCopyButton({ value }: { value: string }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return undefined
    const timeout = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timeout)
  }, [copied])
  const label = copied ? t('common.copied') : t('common.copy')
  return (
    <>
      <MessageAction
        data-slot="code-block-copy-button"
        data-copied={copied || undefined}
        label={label}
        onClick={() => {
          void copyToClipboard(value)
            .then(() => setCopied(true))
            .catch(() => {
              setCopied(false)
              toast.error(t('common.copyFailed'))
            })
        }}
      >
        {copied ? <Check /> : <Copy />}
      </MessageAction>
      <span aria-live="polite" className="sr-only">
        {copied ? label : ''}
      </span>
    </>
  )
}

const FALLBACK_LANGUAGE = 'text'

/** File extensions for the download, by highlighter language id. */
const EXTENSIONS: Record<string, string> = {
  bash: 'sh',
  c: 'c',
  'c++': 'cpp',
  cpp: 'cpp',
  cs: 'cs',
  csharp: 'cs',
  css: 'css',
  go: 'go',
  html: 'html',
  java: 'java',
  javascript: 'js',
  js: 'js',
  json: 'json',
  jsx: 'jsx',
  kotlin: 'kt',
  markdown: 'md',
  md: 'md',
  php: 'php',
  py: 'py',
  python: 'py',
  rb: 'rb',
  ruby: 'rb',
  rust: 'rs',
  rs: 'rs',
  sh: 'sh',
  shell: 'sh',
  sql: 'sql',
  svg: 'svg',
  swift: 'swift',
  ts: 'ts',
  tsx: 'tsx',
  typescript: 'ts',
  xml: 'xml',
  yaml: 'yaml',
  yml: 'yaml',
  zsh: 'sh',
}

export const codeFileExtension = (language: string) =>
  EXTENSIONS[language] ?? 'txt'

// Count source lines, not wrapped rows. A trailing newline from the Markdown
// renderer closes the last line. Keep it in the preview, including blank lines.
function codeBounds(code: string, foldAfter: number) {
  let lines = 1
  let previewEnd = code.length
  let newline = code.indexOf('\n')
  while (newline >= 0 && newline < code.length - 1) {
    if (lines === foldAfter) previewEnd = newline + 1
    lines++
    newline = code.indexOf('\n', newline + 1)
  }
  return { lines, previewEnd }
}

/**
 * 基于 Shiki 的代码块组件。高亮在 Web Worker 里完成（`code-highlight-client`），
 * 主线程不加载 Shiki 与语法文件。
 *
 * - VS Code 级 TextMate 高亮，语言按需动态加载，未知语言安全降级；
 * - 双主题 + 纯 CSS 暗色切换；流式场景按代码长度节流，颜色到达前先显示纯文本；
 * - The header sticks while a long block scrolls past and carries the same
 *   tools as answer tables: wrap long lines, download as a file, view full
 *   size, copy. While streaming it shows the language and a live line count;
 *   the tools appear once the code is complete. Blocks longer than
 *   `foldAfter` lines fold, with a control to show the rest.
 */
export const CodeBlock = memo(function CodeBlock({
  code,
  language,
  showHeader = true,
  variant,
  streaming = false,
  foldAfter = 30,
  className,
}: CodeBlockProps) {
  const { t } = useTranslation()
  const rootAppearance = useResolvedAppearance()
  const scope = useThemeScope()
  const appearance = scope?.appearance ?? rootAppearance
  const [wrap, setWrap] = useState(false)
  const [unfolded, setUnfolded] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const expandButton = useRef<HTMLButtonElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const bodyId = useId()
  const normalizedLanguage = (language || FALLBACK_LANGUAGE).toLowerCase()
  const { lines, previewEnd } = useMemo(
    () => codeBounds(code, foldAfter),
    [code, foldAfter],
  )
  const canFold = !streaming && previewEnd < code.length
  const folded = canFold && !unfolded

  return (
    <CodeFrame
      variant={variant}
      size={showHeader ? 'default' : 'sm'}
      data-code-mode={appearance.resolvedMode}
      data-code-preset={appearance.preset}
      data-wrap={wrap || undefined}
      data-folded={folded || undefined}
      className={cn('code-block my-2', className)}
    >
      {showHeader && (
        // Opaque: code scrolls under the sticky header.
        <CodeBlockHeader className="code-block-header sticky top-0 z-[1] min-h-[var(--control-height)] justify-between border-b border-line-subtle bg-code-bg [background-image:linear-gradient(var(--color-fill-muted),var(--color-fill-muted))] ps-space-md pe-space-xs">
          <CodeBlockTitle className="flex items-baseline gap-space-sm font-mono text-xs font-normal text-fg-subtle">
            <span className="lowercase">{normalizedLanguage}</span>
            {streaming && (
              <span className="tabular-nums" data-code-lines>
                {t('chat.code.lines', { count: lines })}
              </span>
            )}
          </CodeBlockTitle>
          {!streaming && (
            <CodeBlockActions>
              <MessageAction
                data-slot="code-block-wrap-button"
                label={t('chat.code.wrap')}
                aria-pressed={wrap}
                onClick={() => setWrap((value) => !value)}
                className={wrap ? 'bg-fill-pressed text-fg' : undefined}
              >
                <WrapText />
              </MessageAction>
              <MessageAction
                label={t('chat.code.download')}
                onClick={() =>
                  downloadTextFile(
                    code,
                    t('chat.code.filename', {
                      ext: codeFileExtension(normalizedLanguage),
                    }),
                  )
                }
              >
                <Download />
              </MessageAction>
              <MessageAction
                ref={expandButton}
                label={t('chat.code.expand')}
                onClick={() => setExpanded(true)}
              >
                <Maximize2 />
              </MessageAction>
              <CodeBlockCopyButton value={code} />
            </CodeBlockActions>
          )}
        </CodeBlockHeader>
      )}
      <div ref={body} id={bodyId} className="code-block-body">
        <CodeHighlight
          code={folded ? code.slice(0, previewEnd) : code}
          language={normalizedLanguage}
          streaming={streaming}
        />
      </div>
      {canFold && (
        <button
          type="button"
          data-slot="code-block-fold-button"
          aria-controls={bodyId}
          className="code-block-fold flex w-full items-center justify-center gap-space-xs border-t border-line-subtle py-space-xs text-xs text-fg-muted transition-colors hover:bg-fill-hover hover:text-fg"
          aria-expanded={!folded}
          onClick={(event) => {
            // The button moves below the new lines. Keep keyboard focus on
            // the code in view without scrolling back to the first line.
            if (folded && event.detail === 0)
              body.current?.querySelector('pre')?.focus({ preventScroll: true })
            setUnfolded((value) => !value)
          }}
        >
          {folded ? (
            <>
              <ChevronDown className="size-icon-xs" aria-hidden="true" />
              {t('chat.code.showRest', { count: lines - foldAfter })}
            </>
          ) : (
            <>
              <ChevronUp className="size-icon-xs" aria-hidden="true" />
              {t('chat.code.fold')}
            </>
          )}
        </button>
      )}
      {expanded && (
        <Dialog open onOpenChange={setExpanded}>
          <DialogContent size="full" modal returnFocusRef={expandButton}>
            <DialogHeader>
              <DialogTitle className="font-mono lowercase">
                {normalizedLanguage}
              </DialogTitle>
            </DialogHeader>
            <DialogBody>
              <CodeFrame
                data-code-mode={appearance.resolvedMode}
                data-wrap={wrap || undefined}
                className="code-block"
              >
                <CodeHighlight
                  code={code}
                  language={normalizedLanguage}
                  streaming={false}
                />
              </CodeFrame>
            </DialogBody>
          </DialogContent>
        </Dialog>
      )}
    </CodeFrame>
  )
})

CodeBlock.displayName = 'CodeBlock'

export default CodeBlock
