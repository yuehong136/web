import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
  TraceDescription,
} from '@/components/ui/trace'
import { cn } from '@/lib/utils'
import { markdownConfig } from './MarkdownCodeBlock'
import { StreamingXMarkdown } from './streaming-x-markdown'
import '@/components/chat/app-chat-message.css'
import '@/styles/typography.css'

/** How long finished reasoning stays open before it folds into one line. */
export const REASONING_COLLAPSE_DELAY = 1000

/**
 * Seconds spent thinking, measured on this device while the reasoning streams
 * (the backend only sends start and end frames). History has no timing, so it
 * returns null and the line reads “Thought” without a number.
 */
function useThinkingSeconds(active: boolean) {
  const [startedAt, setStartedAt] = useState<number | null>(() =>
    active ? Date.now() : null,
  )
  const [now, setNow] = useState(startedAt)
  useEffect(() => {
    if (!active) return undefined
    const tick = () => {
      const time = Date.now()
      setStartedAt((start) => start ?? time)
      setNow(time)
    }
    const timer = setInterval(tick, 1000)
    return () => {
      clearInterval(timer)
      tick()
    }
  }, [active])
  if (startedAt === null || now === null) return null
  return Math.max(1, Math.round((now - startedAt) / 1000))
}

/**
 * Open while the model thinks, folded ~1 s after it finishes. Once the reader
 * opens or closes it themselves, their choice wins over both.
 */
function useReasoningOpen(thinking: boolean) {
  const [auto, setAuto] = useState(thinking)
  const [chosen, setChosen] = useState<boolean | null>(null)
  const [wasThinking, setWasThinking] = useState(thinking)
  if (wasThinking !== thinking) {
    setWasThinking(thinking)
    if (thinking) setAuto(true)
  }
  useEffect(() => {
    if (thinking || !auto) return undefined
    const timer = setTimeout(() => setAuto(false), REASONING_COLLAPSE_DELAY)
    return () => clearTimeout(timer)
  }, [thinking, auto])
  return [chosen ?? auto, setChosen] as const
}

export interface ReasoningDisclosureProps {
  /** Model reasoning (Markdown). Untrusted model output, never HTML. */
  content: string
  /** Still receiving reasoning. */
  thinking: boolean
  /** Thinking time when the data provides it; otherwise measured locally. */
  seconds?: number
}

/** One line (“Thought for 6 s”); the reasoning itself while it streams or when expanded. */
export const ReasoningDisclosure = memo(function ReasoningDisclosure({
  content,
  thinking,
  seconds,
}: ReasoningDisclosureProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useReasoningOpen(thinking)
  const measured = useThinkingSeconds(thinking)
  const elapsed = seconds ?? measured
  const body = useRef<HTMLDivElement>(null)
  // Streaming reasoning keeps its newest line in view inside the bounded box.
  useLayoutEffect(() => {
    if (thinking && body.current)
      body.current.scrollTop = body.current.scrollHeight
  }, [content, thinking, open])
  return (
    <Trace>
      <TraceCollapsible
        open={open}
        onOpenChange={setOpen}
        data-reasoning={thinking ? 'thinking' : 'complete'}
        className="text-sm text-reasoning-fg"
      >
        <TraceCollapsibleTrigger className="min-h-[var(--control-height-sm)]">
          <TraceLine
            status={thinking ? 'running' : undefined}
            className="text-reasoning-fg"
          >
            <TraceIcon className="text-ai-to">
              <Sparkles />
            </TraceIcon>
            <TraceTitle
              aria-live="polite"
              className={thinking ? 'text-shimmer' : undefined}
            >
              {thinking
                ? t('chat.thread.thinking')
                : elapsed
                  ? t('chat.thread.thoughtFor', { count: elapsed })
                  : t('chat.thread.thought')}
            </TraceTitle>
            {thinking && elapsed && (
              <TraceDescription className="font-mono text-xs">
                {t('chat.thread.seconds', { count: elapsed })}
              </TraceDescription>
            )}
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent className="border-reasoning-line text-reasoning-fg">
          <div
            ref={body}
            className={cn(
              'reasoning-markdown prose prose-sm max-w-none text-fg-muted',
              thinking && 'max-h-48 overflow-y-auto overscroll-contain',
            )}
          >
            <StreamingXMarkdown
              paragraphTag="div"
              config={markdownConfig}
              content={content}
              isStreaming={thinking}
            />
          </div>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  )
})
