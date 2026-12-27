import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Copy, ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { copyToClipboardWithFeedback } from '@/lib/clipboard'

const COPIED_SHOWN_FOR = 2000

/**
 * A copy button that says it worked in place. The text it copies is `value`;
 * a failure is a toast, as there is nothing to fix where the button is.
 */
export function useCopied(value: string, onCopied?: () => void) {
  const { t } = useTranslation()
  // An object, so that copying the same text again starts the time anew.
  const [copied, setCopied] = useState<{ text: string }>()
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(setCopied, COPIED_SHOWN_FOR)
    return () => clearTimeout(timer)
  }, [copied])
  const copy = async () => {
    const done = await copyToClipboardWithFeedback(
      value,
      undefined,
      t('common.copyFailed'),
    )
    if (!done) return
    setCopied({ text: value })
    onCopied?.()
  }
  // What was copied is out of date once the value changes.
  return { copied: copied?.text === value, copy: () => void copy() }
}

/** A link to hand on: readable in full, copied in one press, or opened. */
export function LinkField({
  label,
  value,
  copyLabel,
  focusOnMount = false,
  onCopied,
}: {
  /** Names the field. */
  label: string
  value: string
  copyLabel: string
  /** Starts on the copy button, where the link is what a dialog is for. */
  focusOnMount?: boolean
  onCopied?: () => void
}) {
  const { t } = useTranslation()
  const { copied, copy } = useCopied(value, onCopied)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (focusOnMount) button.current?.focus({ preventScroll: true })
  }, [focusOnMount])
  return (
    <div className="flex flex-wrap items-center gap-space-xs">
      <div className="min-w-0 flex-[1_1_14rem]">
        <Input
          readOnly
          dir="ltr"
          value={value}
          aria-label={label}
          className="bg-sunken text-ellipsis text-fg-muted"
          onFocus={(event) => event.target.select()}
        />
      </div>
      <Button ref={button} type="button" onClick={copy}>
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        {copied ? t('common.copied') : copyLabel}
      </Button>
      <Button asChild variant="outline" size="icon">
        <a
          href={value}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t('common.openInNewTab')}
          title={t('common.openInNewTab')}
        >
          <ExternalLink aria-hidden />
        </a>
      </Button>
      <span aria-live="polite" className="sr-only">
        {copied ? t('common.copied') : ''}
      </span>
    </div>
  )
}
