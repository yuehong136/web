import { useMemo, useState, type ReactNode } from 'react'
import {
  Check,
  LoaderCircle,
  Minus,
  Plug,
  Search,
  Wrench,
  X,
  Zap,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { RunTrace } from '@/components/patterns/chat/trace'
import {
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from '@/components/ui/trace'
import { CodeBlock } from './CodeBlock'
import { ReasoningDisclosure } from './reasoning-disclosure'
import {
  RetrievalLog,
  RetrievalTitle,
  type RetrievalStepData,
} from './retrieval-log'
import {
  isRunTerminal,
  type AgentTimelineNode,
  type RunPhase,
} from '@/lib/streaming'
import {
  parseResearchLog,
  type ResearchLog,
} from '@/lib/chat/parse-research-log'
import { cn } from '@/lib/utils'
import '@/components/chat/app-chat-message.css'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const stringify = (value: unknown): string => {
  if (typeof value === 'string') return value || '""'
  try {
    return JSON.stringify(value, null, 2) ?? String(value)
  } catch {
    return String(value)
  }
}
const hasValue = (value: unknown) =>
  value !== undefined && value !== null && value !== ''

export type StepStatus = ReturnType<typeof getToolStepStatus>

export const getToolStepStatus = (node: AgentTimelineNode, phase: RunPhase) =>
  node.status === 'loading' && isRunTerminal(phase)
    ? 'unconfirmed'
    : node.status === 'abort'
      ? 'unconfirmed'
      : node.status

/** Items in a list result, when the tool returned one (or a JSON list as text). */
function resultCount(result: unknown): number | null {
  if (Array.isArray(result)) return result.length
  if (typeof result !== 'string') return null
  try {
    const parsed: unknown = JSON.parse(result)
    return Array.isArray(parsed) ? parsed.length : null
  } catch {
    return null
  }
}

const STATUS_ICON: Record<StepStatus, ReactNode> = {
  success: <Check aria-hidden strokeWidth={2.5} className="size-icon-xs" />,
  loading: (
    <LoaderCircle
      aria-hidden
      strokeWidth={2.5}
      className="size-icon-xs animate-spin motion-reduce:animate-none"
    />
  ),
  error: <X aria-hidden strokeWidth={2.5} className="size-icon-xs" />,
  unconfirmed: <Minus aria-hidden strokeWidth={2.5} className="size-icon-xs" />,
}

/** Check, spinner, cross or dash in a small tinted dot; the status is also written out. */
function StepDot({ status }: { status: StepStatus }) {
  return (
    <TraceIcon
      className={cn(
        'grid size-4.5 shrink-0 place-items-center rounded-radius-full',
        status === 'success' && 'bg-success-soft text-success-fg',
        status === 'loading' && 'bg-ai-soft text-ai-fg',
        status === 'error' && 'bg-danger-soft text-danger-fg',
        status === 'unconfirmed' && 'bg-sunken text-fg-subtle',
      )}
    >
      {STATUS_ICON[status]}
    </TraceIcon>
  )
}

/** One step line: dot, what ran, then quieter facts (count, status, duration). */
function StepSummary({
  status,
  label,
  tool,
  meta,
  duration,
  interactive = true,
}: {
  status: StepStatus
  interactive?: boolean
  label: ReactNode
  tool?: ReactNode
  meta?: ReactNode
  duration?: string | null
}) {
  const line = (
    <TraceLine
      status={
        status === 'loading'
          ? 'running'
          : status === 'error'
            ? 'error'
            : undefined
      }
    >
      <StepDot status={status} />
      <span className="flex min-w-0 flex-wrap items-center gap-x-space-sm gap-y-space-2xs">
        <TraceTitle
          className={cn(
            'overflow-visible [overflow-wrap:anywhere] whitespace-normal',
            status === 'loading' && !tool && 'text-shimmer',
          )}
        >
          {label}
        </TraceTitle>
        {tool}
        {(meta || duration) && (
          <TraceDescription className="inline-flex min-w-0 shrink items-baseline gap-space-xs">
            {meta}
            {duration && <span className="run-step-duration">{duration}</span>}
          </TraceDescription>
        )}
      </span>
    </TraceLine>
  )
  return interactive ? (
    <TraceCollapsibleTrigger className="run-step-heading">
      {line}
    </TraceCollapsibleTrigger>
  ) : (
    <div className="run-step-heading flex items-center">{line}</div>
  )
}

function ToolStep({
  node,
  phase,
}: {
  node: AgentTimelineNode
  phase: RunPhase
}) {
  const { t, i18n } = useTranslation()
  const status = getToolStepStatus(node, phase)
  const payload = isRecord(node.content) ? node.content : null
  if (node.kind === 'reasoning' && typeof node.content === 'string')
    return (
      <li className="run-step" data-step-status={status}>
        <ReasoningDisclosure
          content={node.content}
          thinking={status === 'loading'}
        />
      </li>
    )
  const toolName = node.metadata?.toolName
  const label = toolName
    ? t(node.kind === 'skill' ? 'chat.steps.skill' : 'chat.steps.tool')
    : node.kind === 'reasoning'
      ? t('chat.runTimeline.reasoningTitle')
      : node.kind === 'system'
        ? t('chat.runTimeline.analysis')
        : node.title || t('chat.runTimeline.step')
  const ToolIcon =
    node.kind === 'mcp' ? Plug : node.kind === 'skill' ? Zap : Wrench
  const count = status === 'success' ? resultCount(payload?.result) : null
  const elapsed = node.metadata?.elapsedMs
  const duration =
    typeof elapsed === 'number' && Number.isFinite(elapsed) && elapsed >= 0
      ? new Intl.NumberFormat(i18n.resolvedLanguage ?? i18n.language, {
          style: 'unit',
          unit: 'second',
          unitDisplay: 'narrow',
          maximumFractionDigits: 1,
        }).format(elapsed / 1000)
      : null
  return (
    <li className="run-step" data-step-status={status}>
      <TraceCollapsible>
        <StepSummary
          status={status}
          label={label}
          tool={
            toolName && (
              <code className="run-step-tool">
                <ToolIcon aria-hidden className="size-icon-xs shrink-0" />
                <span className="min-w-0 truncate">{toolName}</span>
              </code>
            )
          }
          meta={
            <span
              className={cn(
                'run-step-meta',
                status === 'loading' && 'text-shimmer',
                status === 'error' && 'text-danger-fg',
                status === 'success' && count === null && 'sr-only',
              )}
            >
              {count === null
                ? t(`chat.runTimeline.status.${status}`)
                : t('chat.runTimeline.resultCount', { count })}
            </span>
          }
          duration={duration}
        />
        <TraceCollapsibleContent keepMounted className="run-step-content">
          {payload ? (
            <>
              {typeof payload.reasoning === 'string' && payload.reasoning && (
                <ReasoningDisclosure
                  content={payload.reasoning}
                  thinking={status === 'loading'}
                />
              )}
              {(['arguments', 'result', 'error'] as const).map(
                (key) =>
                  (key === 'result' && status === 'success'
                    ? payload.result !== undefined
                    : hasValue(payload[key])) && (
                    <div key={key} className="space-y-space-xs">
                      <p className="text-xs font-medium text-fg-subtle">
                        {t(`chat.runTimeline.${key}`)}
                      </p>
                      <CodeBlock
                        code={stringify(payload[key])}
                        language="json"
                        showHeader={false}
                        variant={key === 'error' ? 'destructive' : 'default'}
                        className="max-h-72 overflow-auto"
                      />
                    </div>
                  ),
              )}
            </>
          ) : hasValue(node.content) ? (
            <p className="whitespace-pre-wrap">{stringify(node.content)}</p>
          ) : (
            <p className="text-fg-subtle">
              {t(
                status === 'loading'
                  ? 'chat.runTimeline.toolRunning'
                  : 'chat.runTimeline.noToolDetail',
              )}
            </p>
          )}
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </li>
  )
}

/** Only summarize what the stream actually reported. A step can fail even
 * when a later retry succeeds and the answer itself finishes normally. */
function TraceSummary({
  steps,
  phase,
  retrieval,
  log,
}: {
  steps: AgentTimelineNode[]
  phase?: RunPhase
  retrieval?: RetrievalStepData | null
  log: ResearchLog
}) {
  const { t } = useTranslation()
  const count = steps.length + (retrieval ? 1 : 0)
  const statuses = phase
    ? steps.map((node) => getToolStepStatus(node, phase))
    : []
  const retrieving = retrieval?.status === 'loading'
  const interrupted = retrieval?.status === 'interrupted'
  const passages = passagesFound(retrieval, log, phase)
  const failed = statuses.filter((status) => status === 'error').length
  const pending = statuses.filter((status) => status === 'unconfirmed').length
  // State the active or failed operation. Keep arguments and results behind
  // the disclosure, and avoid attributing several outcomes to a single name.
  const attention = statuses.flatMap((status, index) =>
    status === 'success' ? [] : [steps[index]],
  )
  const tool =
    !retrieving && !interrupted && attention.length === 1
      ? attention[0].metadata?.toolName
      : undefined
  if (!steps.length && retrieval) {
    return (
      <>
        <RetrievalTitle status={retrieval.status} log={log} />
        {passages && <span>{t(passages.key, { count: passages.count })}</span>}
      </>
    )
  }
  return (
    <>
      {tool && (
        <span className="run-trace-operation" title={tool}>
          {tool}
        </span>
      )}
      <span>{t('chat.runTimeline.count', { count })}</span>
      {retrieving ? (
        <RetrievalTitle status="loading" log={log} />
      ) : (
        statuses.includes('loading') && (
          <span className="text-shimmer">
            {t('chat.runTimeline.status.loading')}
          </span>
        )
      )}
      {passages && <span>{t(passages.key, { count: passages.count })}</span>}
      {interrupted && <RetrievalTitle status="interrupted" log={log} />}
      {failed > 0 && (
        <span className="text-danger-fg">
          {t('chat.runTimeline.failed', { count: failed })}
        </span>
      )}
      {pending > 0 && (
        <span className="text-warning-fg">
          {t('chat.runTimeline.unconfirmed', { count: pending })}
        </span>
      )}
    </>
  )
}

const retrievalStatus = (status: RetrievalStepData['status']): StepStatus =>
  status === 'loading'
    ? 'loading'
    : status === 'complete'
      ? 'success'
      : 'unconfirmed'

/**
 * The passages behind the answer: those kept from what the searches in its log
 * found, or simply those found. An answer without sources only has the numbers
 * its log reported, and those count once it is done.
 */
const passagesFound = (
  retrieval: RetrievalStepData | null | undefined,
  log: ResearchLog,
  phase?: RunPhase,
) => {
  if (retrieval?.status !== 'complete') return undefined
  if (retrieval.hits !== undefined)
    return {
      key: log.searches ? 'chat.research.kept' : 'chat.steps.hits',
      count: retrieval.hits,
    }
  return log.searches && (!phase || isRunTerminal(phase))
    ? { key: 'chat.steps.hits', count: log.passages }
    : undefined
}

function RetrievalStep({
  status,
  content,
  passages,
  log,
  open,
  onOpenChange,
}: Omit<RetrievalStepData, 'hits'> & {
  passages: ReturnType<typeof passagesFound>
  log: ResearchLog
  open: boolean
  onOpenChange: (next: boolean) => void
}) {
  const { t } = useTranslation()
  const stepStatus = retrievalStatus(status)
  return (
    <li
      className="run-step"
      data-step-status={stepStatus}
      data-step-kind="retrieval"
      aria-busy={status === 'loading' || undefined}
    >
      <TraceCollapsible open={open} onOpenChange={onOpenChange}>
        <StepSummary
          interactive={Boolean(content)}
          status={stepStatus}
          label={
            <span aria-live="polite">
              <RetrievalTitle status={status} log={log} />
            </span>
          }
          meta={
            passages ? (
              <span className="run-step-meta">
                {t(passages.key, { count: passages.count })}
              </span>
            ) : undefined
          }
        />
        {content && (
          <TraceCollapsibleContent keepMounted>
            <RetrievalLog
              content={content}
              log={log}
              running={status === 'loading'}
            />
          </TraceCollapsibleContent>
        )}
      </TraceCollapsible>
    </li>
  )
}

/**
 * Observed steps only, as one compact list: retrieval, then each tool, MCP or
 * skill call with its name · result count · duration, arguments and results
 * behind the line. There are no predicted steps, percentages or approval
 * buttons: the web backend cannot pause an MCP write for confirmation, so the
 * list only reports what ran.
 */
export function RunTimeline({
  nodes,
  phase,
  retrieval,
}: {
  nodes: AgentTimelineNode[]
  /** Tool steps need the run phase to tell unfinished from unconfirmed. */
  phase?: RunPhase
  retrieval?: RetrievalStepData | null
}) {
  const { t } = useTranslation()
  // A retrieval that started on its own can gain tool steps mid-stream.
  // Keep the same outer trigger and carry an open log into the new list.
  const [logOpen, setLogOpen] = useState(false)
  const content = retrieval?.content ?? ''
  const log = useMemo(() => parseResearchLog(content), [content])
  const steps = phase
    ? nodes.filter((node) => node.kind !== 'answer' && node.kind !== 'error')
    : []
  if (!steps.length && !retrieval) return null
  const single = !steps.length && retrieval
  return (
    <section
      data-run-phase={phase}
      data-run-timeline
      data-step-kind={single ? 'retrieval' : undefined}
      data-step-status={single ? retrievalStatus(single.status) : undefined}
      aria-label={t('chat.runTimeline.title')}
    >
      <RunTrace
        title={t('chat.runTimeline.title')}
        icon={single ? <Search /> : undefined}
        onOpenChange={single ? setLogOpen : undefined}
        summary={
          <TraceSummary
            steps={steps}
            phase={phase}
            retrieval={retrieval}
            log={log}
          />
        }
      >
        {single ? (
          content ? (
            <RetrievalLog
              content={content}
              log={log}
              running={single.status === 'loading'}
            />
          ) : null
        ) : (
          <ol className="run-steps">
            {retrieval && (
              <RetrievalStep
                {...retrieval}
                passages={passagesFound(retrieval, log, phase)}
                log={log}
                open={logOpen}
                onOpenChange={setLogOpen}
              />
            )}
            {phase &&
              steps.map((node) => (
                <ToolStep key={node.id} node={node} phase={phase} />
              ))}
          </ol>
        )}
      </RunTrace>
    </section>
  )
}
