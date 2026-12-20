import { memo, useId, useMemo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { markdownConfig, useMarkdownComponents } from './MarkdownCodeBlock'
import { AnswerListView, AnswerQuote, AnswerTable } from './answer-elements'
import { AnswerReading } from './answer-reading'
import { ChatBubbleLoading, StreamPause } from './ChatBubbleLoading'
import { ReasoningDisclosure } from './reasoning-disclosure'
import { CarouselWrapper } from './CarouselWrapper'
import { ReferenceImageList } from './ReferenceImageList'
import { createCitationChipComponent } from './citation-chip'
import { SourceStrip } from './source-strip'
import { StreamingXMarkdown } from './streaming-x-markdown'
import { RunTimeline, type RetrievalStepData } from './run-timeline'
import { AnswerIdentity, type AnswerIdentityProps } from './answer-identity'
import { useBrandGlyphRunState } from '@/components/layout/brand-glyph'
import type { EvidenceOptions } from './chat-workspace-context'
import { ArtifactMessageContext } from '@/components/chat/artifact-message-context'
import { ContextActivity } from './context-activity'
import { ContextManifestSummary } from '@/components/chat/context-manifest-summary'
import type { ContextManifest } from '@/lib/ai-workspace/contracts'
import type { AgentTimelineNode, RunPhase } from '@/lib/streaming'
import { copyToClipboardWithFeedback } from '@/lib/clipboard'
import { prepareAnswer } from '@/utils/message-utils'
import { extractThinkContent } from '@/utils/think-utils'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import { withoutPartialCitation } from '@/utils/reference-utils'
import '@/components/chat/app-chat-message.css'
import '@/styles/typography.css'

const NO_REFERENCES: ReferenceChunk[] = []
export interface MessagePartsProps {
  content: string
  thinking?: string
  messageId?: string
  /** Who answered (provider logo, model name) and when, shown above the answer. */
  identity?: AnswerIdentityProps
  contextManifest?: ContextManifest
  references?: ReferenceChunk[]
  run: { phase?: RunPhase; steps?: AgentTimelineNode[] }
  notice?: ReactNode
  /** A narrow panel (a run panel, a floating widget) reads at the small text size. */
  density?: 'comfortable' | 'compact'
  /** `options.messageId` is this message's id, so one stable handler serves every message. */
  onViewReference: (
    chunk: ReferenceChunk,
    references: ReferenceChunk[],
    options?: EvidenceOptions & { messageId?: string },
  ) => void
}

/** Identity, observed steps, reasoning, text and citations share one rendering path. */
export const MessageParts = memo(function MessageParts({
  content,
  thinking,
  messageId,
  identity,
  contextManifest,
  references = NO_REFERENCES,
  run,
  notice,
  density,
  onViewReference,
}: MessagePartsProps) {
  const { t } = useTranslation()
  const generatedMessageId = useId()
  const isStreaming = run.phase === 'running' || run.phase === 'cancelRequested'
  const fallback = useMemo(() => extractThinkContent(content), [content])
  const nodes = run.steps ?? []
  const lastNode = nodes.at(-1)
  const trailingReasoning =
    lastNode?.kind === 'reasoning' && typeof lastNode.content === 'string'
      ? lastNode.content
      : ''
  const chainNodes = trailingReasoning ? nodes.slice(0, -1) : nodes
  const hasToolFlow = chainNodes.some((node) =>
    ['tool', 'mcp', 'skill', 'system'].includes(node.kind),
  )
  const thinkContent =
    trailingReasoning || (nodes.length ? '' : thinking || fallback.thinkContent)
  const mainContent = isStreaming
    ? withoutPartialCitation(fallback.mainContent)
    : fallback.mainContent
  const glyphState = useBrandGlyphRunState(isStreaming, Boolean(mainContent))
  const answer = useMemo(
    () => prepareAnswer(mainContent, references),
    [mainContent, references],
  )
  const { parts, carouselGroups, citationTag } = answer
  // Stable while streaming text grows, so the citation chips keep their identity.
  const citedKey = answer.cited
    .map((chunk) => references.indexOf(chunk))
    .join(',')
  const cited = useMemo(
    () =>
      citedKey ? citedKey.split(',').map((index) => references[+index]) : [],
    [citedKey, references],
  )
  // Until the final frame supplies the chunks, markers are plain numbers.
  const citationComponents = useMemo(
    () =>
      citationTag
        ? {
            [citationTag]: createCitationChipComponent(references, {
              onViewDetail: (chunk) =>
                onViewReference(chunk, references, { cited, messageId }),
              onCopy: (text) =>
                void copyToClipboardWithFeedback(
                  text,
                  t('common.copied'),
                  t('common.copyFailed'),
                ),
            }),
          }
        : undefined,
    [citationTag, references, cited, messageId, onViewReference, t],
  )
  const answerComponents = useMemo(
    () => ({
      table: AnswerTable,
      ul: AnswerListView,
      blockquote: AnswerQuote,
      ...citationComponents,
    }),
    [citationComponents],
  )
  const markdownComponents = useMarkdownComponents(answerComponents)
  const renderPart = (part: string, key?: string) => (
    <StreamingXMarkdown
      key={key}
      paragraphTag="div"
      config={markdownConfig}
      components={markdownComponents}
      content={part}
      isStreaming={isStreaming}
    />
  )
  const retrieval: RetrievalStepData | null =
    fallback.retrievalStatus === 'none'
      ? null
      : {
          status:
            fallback.retrievalStatus === 'complete'
              ? 'complete'
              : isStreaming
                ? 'loading'
                : 'interrupted',
          content: fallback.retrievalContent.replace(/<\/?br\s*\/?>/gi, '\n'),
          hits: references.length || undefined,
        }
  const showSources = references.length > 0 && !isStreaming
  const openChunks = () =>
    onViewReference(cited[0] ?? references[0], references, {
      view: 'chunks',
      cited,
      messageId,
    })
  const attribution = identity && (
    <AnswerIdentity
      {...identity}
      glyphState={glyphState}
      glyphPulse={mainContent.length}
    />
  )
  return (
    <ArtifactMessageContext value={messageId ?? generatedMessageId}>
      <div
        className="message-parts space-y-space-sm"
        data-run-phase={run.phase}
        data-density={density === 'compact' ? 'compact' : undefined}
      >
        {contextManifest ? (
          <ContextManifestSummary
            manifest={contextManifest}
            activity={
              <ContextActivity
                steps={chainNodes}
                phase={run.phase}
                hits={showSources ? references.length : 0}
                cited={cited.length}
                onInspect={openChunks}
              />
            }
          >
            {attribution}
          </ContextManifestSummary>
        ) : (
          attribution
        )}
        <RunTimeline
          nodes={hasToolFlow ? chainNodes : []}
          phase={run.phase}
          retrieval={retrieval}
        />
        {thinkContent && (
          <ReasoningDisclosure
            key={messageId}
            content={thinkContent}
            thinking={
              isStreaming &&
              (trailingReasoning
                ? lastNode?.status === 'loading'
                : Boolean(thinking) || fallback.status === 'thinking')
            }
          />
        )}
        {mainContent && (
          <AnswerReading
            key={messageId}
            references={references}
            cited={cited}
            content={mainContent}
            streaming={isStreaming}
            compact={density === 'compact'}
          >
            {carouselGroups.length
              ? parts.flatMap((part, index) => [
                  part.trim() && renderPart(part, `text-${index}`),
                  carouselGroups[index] && (
                    <CarouselWrapper
                      key={`carousel-${index}`}
                      group={carouselGroups[index]}
                      chunks={references}
                    />
                  ),
                ])
              : renderPart(parts[0])}
            {run.phase === 'running' && <StreamPause key={mainContent} />}
          </AnswerReading>
        )}
        {isStreaming &&
          !mainContent &&
          !thinkContent &&
          !nodes.length &&
          fallback.retrievalStatus === 'none' && (
            <ChatBubbleLoading showGlyph={identity?.speaker !== 'brand'} />
          )}
        {notice}
        {showSources && (
          <>
            <ReferenceImageList
              referenceChunks={references}
              cited={cited}
              onImageClick={(chunk) =>
                onViewReference(chunk, references, { cited, messageId })
              }
            />
            <SourceStrip
              references={references}
              cited={cited}
              onOpen={(chunk) =>
                onViewReference(chunk, references, { cited, messageId })
              }
              onShowAll={openChunks}
            />
          </>
        )}
      </div>
    </ArtifactMessageContext>
  )
})
