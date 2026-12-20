import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { BrandGlyph } from '@/components/layout/brand-glyph'
import '@/components/chat/app-chat-message.css'

/**
 * The answer has not started yet: one quiet “Thinking…” line. Pass
 * `showGlyph={false}` where the answer's identity row already shows the
 * thinking glyph.
 */
export const ChatBubbleLoading = React.memo(
  ({ showGlyph = true }: { showGlyph?: boolean }) => {
    const { t } = useTranslation()
    return (
      <output
        className="inline-flex min-h-[var(--control-height-sm)] items-center gap-space-xs text-sm text-fg-muted"
        aria-label={t('common.loading')}
      >
        {showGlyph && (
          <BrandGlyph state="thinking" className="size-icon-md text-fg" />
        )}
        <span className="text-shimmer">{t('chat.thread.thinking')}</span>
      </output>
    )
  },
)

ChatBubbleLoading.displayName = 'ChatBubbleLoading'

/** Remount only this timer on a new answer fragment. Keep the markdown and its focus intact. */
export function StreamPause() {
  const { t } = useTranslation()
  const [paused, setPaused] = React.useState(false)
  React.useEffect(() => {
    const timer = window.setTimeout(() => setPaused(true), 600)
    return () => window.clearTimeout(timer)
  }, [])
  if (!paused) return null
  return (
    <output
      aria-label={t('common.loading')}
      className="inline-flex items-center gap-space-2xs text-fg-muted"
    >
      {[0, 1, 2].map((index) => (
        <span
          key={index}
          aria-hidden
          className="size-1.5 rounded-full bg-current motion-safe:animate-pulse"
          style={{ animationDelay: `${index * 180}ms` }}
        />
      ))}
    </output>
  )
}
