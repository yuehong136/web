import { useTranslation } from 'react-i18next'
import { ArrowDown } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * The "back to latest" button of a chat log. Shown while the end of
 * the conversation is out of view. It sits outside the scrolling log so
 * it never covers code, trace output or keyboard focus on a narrow screen.
 */
export function ChatJumpToLatest({
  hasNewContent,
  onJump,
  className,
}: {
  hasNewContent: boolean
  onJump: () => void
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      onClick={onJump}
      data-chat-jump-to-latest
      className={cn(
        'my-space-xs flex shrink-0 items-center gap-space-xs self-center rounded-radius-full border border-line bg-raised px-space-md py-space-xs text-sm text-fg-muted shadow-elevation-medium outline-hidden transition-colors hover:text-fg focus-visible:ring-2 focus-visible:ring-line-focus',
        className,
      )}
    >
      <ArrowDown className="size-icon-sm" aria-hidden="true" />
      <span>
        {hasNewContent ? t('chat.scroll.newContent') : t('chat.scroll.latest')}
      </span>
    </button>
  )
}
