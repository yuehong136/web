import { lazy, useEffect, useRef, useState, type ReactNode } from 'react'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import { readOutline, type Heading } from './answer-headings'
import { loadAnswerEnhancements as load, OnDemand } from './answer-elements'
import { FinalAnswer } from './chat-workspace-context'
import './answer-reading.css'
import '@/styles/typography.css'

// The outline, the reader and their buttons arrive with the rest of what a
// finished answer adds. The text never waits for them; the request goes out
// as soon as an answer starts streaming.
const Outline = lazy(async () => ({ default: (await load()).ReadingOutline }))
const Actions = lazy(async () => ({ default: (await load()).ReadingActions }))

export function AnswerReading({
  content,
  streaming,
  compact,
  references,
  cited,
  children,
}: {
  content: string
  streaming: boolean
  compact: boolean
  references: ReferenceChunk[]
  cited: ReferenceChunk[]
  children: ReactNode
}) {
  const body = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDetailsElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [reading, setReading] = useState(false)
  const [outline, setOutline] = useState<{
    source: string
    sections: Heading[]
  } | null>(null)
  useEffect(() => {
    if (streaming) void load().catch(() => undefined)
  }, [streaming])
  useEffect(() => {
    if (streaming) return
    // Wait for the final Markdown pass. Do no indexing while tokens arrive.
    const frame = requestAnimationFrame(() => {
      if (!body.current) return
      const sections = readOutline(body.current)
      setOutline(sections.length ? { source: content, sections } : null)
    })
    return () => cancelAnimationFrame(frame)
  }, [content, streaming])
  const headings =
    !streaming && outline?.source === content ? outline.sections : []
  const tools = {
    content,
    headings,
    bodyRef: body,
    menuRef: menu,
    triggerRef: trigger,
    onRead: () => setReading(true),
  }
  return (
    <>
      {headings.length >= 3 && (
        <OnDemand>
          <Outline {...tools} />
        </OnDemand>
      )}
      <div
        ref={body}
        // Text of a finished answer: what the selection toolbar works on.
        data-answer-text={streaming ? undefined : true}
        className={
          compact
            ? 'bubble-copy-text markdown-content prose prose-sm max-w-none'
            : 'bubble-copy-text markdown-content prose max-w-none'
        }
      >
        <FinalAnswer value={streaming ? null : content}>{children}</FinalAnswer>
      </div>
      {!streaming && (
        <OnDemand>
          <Actions
            {...tools}
            reading={reading}
            onReadingChange={setReading}
            references={references}
            cited={cited}
          >
            {children}
          </Actions>
        </OnDemand>
      )}
    </>
  )
}
