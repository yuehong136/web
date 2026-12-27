import { useState } from 'react'
import { Quote, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import './composer-quote.css'

/**
 * The passage the next question is about, above the draft. Without one it
 * takes no room, and until there has been one it renders nothing.
 */
export function ComposerQuote({
  quote,
  onRemove,
}: {
  quote: string
  onRemove: () => void
}) {
  const { t } = useTranslation()
  // While it closes it keeps its text.
  const [shown, setShown] = useState(quote)
  if (quote && quote !== shown) setShown(quote)
  // A quote the draft came with is simply there; a later one slides in.
  const [arrives] = useState(!quote)
  if (!shown) return null
  return (
    <div
      className="composer-quote"
      data-arrives={arrives || undefined}
      data-open={quote ? true : undefined}
      inert={!quote}
    >
      <div className="min-h-0 min-w-0 overflow-hidden">
        <figure
          aria-label={t('chat.quote.label')}
          className="mx-space-sm mt-space-sm flex items-start gap-space-sm rounded-radius-lg bg-fill-muted py-space-2xs pr-space-2xs pl-space-sm text-sm text-fg-muted"
        >
          <Quote
            aria-hidden="true"
            className="mt-space-xs size-icon-sm shrink-0 text-accent-fg"
          />
          <p
            title={shown}
            className="my-space-2xs line-clamp-2 min-w-0 flex-1 wrap-anywhere"
          >
            {shown}
          </p>
          <Tooltip content={t('chat.quote.remove')} asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t('chat.quote.remove')}
              onClick={(event) => {
                // The button leaves with the quote.
                event.currentTarget.form
                  ?.querySelector('textarea')
                  ?.focus({ preventScroll: true })
                onRemove()
              }}
            >
              <X aria-hidden="true" />
            </Button>
          </Tooltip>
        </figure>
      </div>
    </div>
  )
}
