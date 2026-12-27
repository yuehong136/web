import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Copy } from 'lucide-react'
import '@/components/chat/code-block.css'
import { useCopied } from '@/components/patterns/link-field'
import { Button } from '@/components/ui/button'
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockHeader,
} from '@/components/ui/code-block'
import { ErrorBoundary } from '@/components/ui/error-boundary'

const CodeHighlight = lazy(() =>
  import('@/components/chat/code-highlight').then((module) => ({
    default: module.CodeHighlight,
  })),
)

/** The code to paste, with where it goes. */
export function EmbedCode({ code, hint }: { code: string; hint: string }) {
  const { t } = useTranslation()
  const { copied, copy } = useCopied(code)
  const plain = <CodeBlockContent className="shiki">{code}</CodeBlockContent>
  return (
    <CodeBlock className="share-code code-block">
      <CodeBlockHeader className="border-b border-line-subtle py-space-xs ps-space-base pe-space-xs">
        <p className="min-w-0 text-xs">{hint}</p>
        <CodeBlockActions>
          <Button variant="outline" size="sm" onClick={copy}>
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            {copied ? t('common.copied') : t('agent.shareEmbed.copyCode')}
          </Button>
          <span aria-live="polite" className="sr-only">
            {copied ? t('common.copied') : ''}
          </span>
        </CodeBlockActions>
      </CodeBlockHeader>
      <ErrorBoundary fallback={() => plain}>
        <Suspense fallback={plain}>
          <CodeHighlight code={code} language="html" streaming={false} />
        </Suspense>
      </ErrorBoundary>
    </CodeBlock>
  )
}
