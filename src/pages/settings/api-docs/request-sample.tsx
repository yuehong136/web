import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Copy } from 'lucide-react'
import '@/components/chat/code-block.css'
import { Button } from '@/components/ui/button'
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockHeader,
} from '@/components/ui/code-block'
import { ErrorBoundary } from '@/components/ui/error-boundary'
import { SegmentedControl } from '@/components/ui/segmented-control'
import {
  SAMPLE_LANGUAGES,
  type SampleLanguage,
  type SampleRequest,
} from './request-samples'
import { useSampleLanguage } from './sample-language'
import './api-docs.css'

const CodeHighlight = lazy(() =>
  import('@/components/chat/code-highlight').then((module) => ({
    default: module.CodeHighlight,
  })),
)

const languages = Object.entries(SAMPLE_LANGUAGES).map(
  ([value, { label }]) => ({
    value: value as SampleLanguage,
    label,
  }),
)

/** Whether the element has come near the visible part of the page. */
function useReached<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [reached, setReached] = useState(false)
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        setReached(true)
        observer.disconnect()
      },
      { rootMargin: '400px' },
    )
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return [ref, reached] as const
}

interface RequestSampleProps {
  request: SampleRequest
  /** Names the copy button. */
  copyLabel: string
  copied: boolean
  onCopy: (code: string) => void
}

/** The request of one endpoint, ready to run, in the language chosen last. */
export function RequestSample({
  request,
  copyLabel,
  copied,
  onCopy,
}: RequestSampleProps) {
  const { t } = useTranslation()
  const language = useSampleLanguage((state) => state.language)
  const { highlight, write } = SAMPLE_LANGUAGES[language]
  const code = write(request)
  const [root, reached] = useReached<HTMLDivElement>()

  // Every sample on the page changes its height with the language. The one
  // whose switch was pressed stays where it is under the pointer.
  const pressedAt = useRef<number | null>(null)
  useLayoutEffect(() => {
    const element = root.current
    if (pressedAt.current === null || !element) return
    const moved = element.getBoundingClientRect().top - pressedAt.current
    pressedAt.current = null
    const scroller = element.closest('[data-scroll-root]')
    if (scroller) scroller.scrollTop += moved
  }, [language, root])

  const plain = <CodeBlockContent className="shiki">{code}</CodeBlockContent>
  return (
    <CodeBlock ref={root} className="api-sample code-block">
      <CodeBlockHeader className="border-b border-line-subtle p-space-xs">
        <SegmentedControl
          size="sm"
          aria-label={t('settings.apiDocs.sampleLanguage')}
          value={language}
          onValueChange={(next) => {
            pressedAt.current =
              root.current?.getBoundingClientRect().top ?? null
            useSampleLanguage.setState({ language: next })
          }}
          options={languages}
        />
        <CodeBlockActions>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={copyLabel}
            onClick={() => onCopy(code)}
          >
            {copied ? (
              <Check
                className="size-icon-sm text-success-fg"
                aria-hidden="true"
              />
            ) : (
              <Copy className="size-icon-sm" aria-hidden="true" />
            )}
          </Button>
        </CodeBlockActions>
      </CodeBlockHeader>
      {reached ? (
        <ErrorBoundary fallback={() => plain}>
          <Suspense fallback={plain}>
            <CodeHighlight code={code} language={highlight} streaming={false} />
          </Suspense>
        </ErrorBoundary>
      ) : (
        plain
      )}
    </CodeBlock>
  )
}
