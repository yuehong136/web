import { useTranslation } from 'react-i18next'
import { Check, Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useCopyFeedback } from '@/hooks/use-copy-feedback'

/** What the connector reported, word for word. It is text, never markup. */
export function RawMessage({ message }: { message: string }) {
  const { t } = useTranslation()
  const { copiedStates, copyWithFeedback } = useCopyFeedback()
  const copied = copiedStates.message
  return (
    <div className="relative min-w-0">
      <pre className="ds-raw-message scroll-area rounded-radius-md border border-line-subtle bg-surface text-xs text-fg-muted">
        {message}
      </pre>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="absolute top-space-2xs right-space-2xs bg-surface"
        aria-label={t(copied ? 'common.copied' : 'common.copy')}
        onClick={() => void copyWithFeedback(message, 'message')}
      >
        {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      </Button>
    </div>
  )
}
