import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, Copy, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { copyToClipboardWithFeedback } from '@/lib/clipboard'

interface FillJsonProps {
  value: string
  onChange: (value: string) => void
  invalid: boolean
  /** The answer as the model wrote it, also when it could not be used. */
  aiOutput: string
  aiFilling: boolean
}

/** The same values as one JSON object, and what the model answered. */
export function FillJson({
  value,
  onChange,
  invalid,
  aiOutput,
  aiFilling,
}: FillJsonProps) {
  const { t } = useTranslation()
  const errorId = useId()
  return (
    <>
      <div className="relative">
        <Textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          // A half-typed object could not take the answer that is on its way.
          readOnly={aiFilling}
          aria-label={t('aiTools.autoFill.fill.tabs.json')}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          className="min-h-60 resize-none font-mono text-sm"
        />
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t('aiTools.autoFill.fill.copyJson')}
          onClick={() =>
            copyToClipboardWithFeedback(
              value,
              t('aiTools.autoFill.fill.jsonCopied'),
              t('aiTools.autoFill.fill.copyFailed'),
            )
          }
          className="absolute top-space-xs right-space-xs"
        >
          <Copy aria-hidden="true" />
        </Button>
      </div>
      {invalid ? (
        <p id={errorId} role="alert" className="text-sm text-danger-fg">
          {t('aiTools.autoFill.fill.jsonInvalid')}
        </p>
      ) : null}
      {aiOutput ? (
        <details className="group rounded-radius-lg border border-line">
          <summary className="flex cursor-pointer list-none items-center gap-space-xs px-space-base py-space-sm text-sm font-medium text-fg hover:bg-fill-hover [&::-webkit-details-marker]:hidden">
            <Sparkles className="size-icon-sm text-ai-to" aria-hidden="true" />
            <span className={aiFilling ? 'flex-1 text-shimmer' : 'flex-1'}>
              {t('aiTools.autoFill.fill.rawOutput')}
            </span>
            <ChevronDown
              className="size-icon-sm transition-transform group-open:rotate-180 motion-reduce:transition-none"
              aria-hidden="true"
            />
          </summary>
          <pre className="max-h-40 overflow-auto border-t border-line-subtle p-space-base text-xs whitespace-pre-wrap text-fg-muted">
            {aiOutput}
          </pre>
        </details>
      ) : null}
    </>
  )
}
