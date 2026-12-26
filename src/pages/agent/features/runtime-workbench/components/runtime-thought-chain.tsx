import { Badge, badgeLook } from '@/components/ui/badge'
import { RuntimeTimeline, type RuntimeTimelineItem } from './runtime-timeline'
import {
  type RuntimeThoughtChainNode,
  resolveRuntimeThoughtNodeName,
} from '../thought-chain-utils'
import { useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { TraceNodeLocator } from '../../trace-workbench/components/trace-node-locator'
import {
  ACTION_BADGE_MAP,
  RuntimeStatusBadge,
  RuntimeThoughtPayload,
  formatElapsedTime,
  getActionIcon,
  summarizeValue,
} from './runtime-thought-chain-parts'
import {
  RuntimeToolCallRows,
  runtimeToolCallName,
} from './runtime-tool-call-rows'

interface RuntimeThoughtChainProps {
  nodes: RuntimeThoughtChainNode[]
  /** The canvas that ran, for steps that can be found on it. */
  canvasId?: string
  compact?: boolean
  messageError?: string
}

export function RuntimeThoughtChain({
  nodes,
  canvasId,
  compact = false,
  messageError,
}: RuntimeThoughtChainProps) {
  const { t } = useTranslation()
  // A user's choice wins over new frames that update the active step.
  const [manual, setManual] = useState<Record<string, boolean>>({})
  const expandedKeys = nodes
    .filter(
      (node, index) =>
        manual[node.key] ??
        (node.status === 'loading' ||
          node.status === 'error' ||
          (!compact && index === nodes.length - 1)),
    )
    .map((node) => node.key)
  const onExpand = (next: string[], changed: string) => {
    setManual((current) => ({ ...current, [changed]: next.includes(changed) }))
  }

  if (nodes.length === 0) {
    return null
  }

  const items: RuntimeTimelineItem[] = nodes.map((node) => {
    const elapsed = formatElapsedTime(node.elapsedTime)
    // What a call was given and what it reported, for whoever builds the Agent.
    const toolDetails = node.tools.filter(
      (tool) => tool.args != null || tool.error,
    )
    const hasContent =
      toolDetails.length > 0 ||
      [node.inputs, node.outputs, node.thoughts, node.error].some(
        (value) => value != null && value !== '',
      )
    const inputSummary = summarizeValue(node.inputs, '', t)
    const outputSummary = summarizeValue(node.outputs, '', t)
    const ActionIcon = getActionIcon(node.actionKind)
    const open = expandedKeys.includes(node.key)
    const name = resolveRuntimeThoughtNodeName(node, t)

    return {
      key: node.key,
      title: (
        <span className="flex min-w-0 items-center gap-space-xs">
          {!compact && (
            <Badge
              {...badgeLook(ACTION_BADGE_MAP[node.actionKind])}
              className="shrink-0"
            >
              {t(node.actionLabelKey)}
            </Badge>
          )}
          <span
            className="line-clamp-2 min-w-0 flex-1 text-sm font-medium [overflow-wrap:anywhere] whitespace-normal text-fg"
            title={name}
          >
            {name}
          </span>
          {compact ? <RuntimeStatusBadge status={node.status} /> : null}
          {!compact && elapsed ? (
            <span className="shrink-0 text-xs text-fg-subtle">{elapsed}</span>
          ) : null}
        </span>
      ),
      description: (
        <div className="space-y-space-xs text-xs text-fg-muted">
          <div className="flex min-w-0 flex-wrap items-baseline gap-space-xs">
            {compact ? (
              <>
                <span>{t(node.actionLabelKey)}</span>
                {elapsed && <span className="tabular-nums">· {elapsed}</span>}
              </>
            ) : (
              <>
                <RuntimeStatusBadge status={node.status} />
                {node.componentType && <span>{node.componentType}</span>}
              </>
            )}
          </div>
          <RuntimeToolCallRows calls={node.tools} />
          {node.warnings.map((warning) => (
            <output
              key={warning.model ?? warning.feature}
              data-step-warning={warning.feature}
              className="flex min-w-0 items-start gap-space-xs text-warning-fg"
            >
              <TriangleAlert aria-hidden className="mt-0.5 size-3 shrink-0" />
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {warning.model
                  ? t('agent.runtimePanel.thoughtChain.toolsUnused', {
                      model: warning.model,
                    })
                  : t('agent.runtimePanel.thoughtChain.toolsUnusedUnnamed')}
              </span>
            </output>
          ))}
          {!open && inputSummary && outputSummary ? (
            <div className="line-clamp-1 break-all">
              {t('agent.runtimePanel.thoughtChain.ioSummary', {
                input: inputSummary,
                output: outputSummary,
              })}
            </div>
          ) : null}
        </div>
      ),
      status: node.status,
      blink: node.blink,
      icon: (
        <span className="inline-flex size-6 items-center justify-center rounded-radius-full border border-line-subtle bg-surface text-fg-muted">
          <ActionIcon className="size-3.5" />
        </span>
      ),
      content: hasContent ? (
        <div
          className="space-y-space-sm"
          data-repeats-run-error={
            (open && node.error && node.error === messageError) || undefined
          }
        >
          <RuntimeThoughtPayload
            label={t('agent.runtimePanel.thoughtChain.error')}
            value={node.error}
            tone="error"
          />
          <RuntimeThoughtPayload
            label={t('agent.runtimePanel.thoughtChain.thoughts')}
            value={node.thoughts}
          />
          {toolDetails.map((tool) => {
            const name = runtimeToolCallName(tool)
            return (
              <div key={tool.callId} className="space-y-space-sm">
                <RuntimeThoughtPayload
                  label={t(
                    tool.argsTruncated
                      ? 'agent.runtimePanel.toolCall.argumentsTruncated'
                      : 'agent.runtimePanel.toolCall.arguments',
                    { name },
                  )}
                  value={tool.args}
                />
                <RuntimeThoughtPayload
                  label={t('agent.runtimePanel.toolCall.error', { name })}
                  value={tool.error}
                  tone="error"
                />
              </div>
            )
          })}
          <RuntimeThoughtPayload
            label={t('agent.runtime.input')}
            value={node.inputs}
          />
          <RuntimeThoughtPayload
            label={t('agent.runtime.output')}
            value={node.outputs}
          />
        </div>
      ) : undefined,
      footer: compact ? undefined : (
        <div className="flex min-w-0 items-center gap-space-xs text-xs text-fg-subtle">
          <span className="shrink-0">
            {t('agent.runtimePanel.thoughtChain.eventCount', {
              count: node.eventCount,
            })}
          </span>
          {node.componentType ? (
            <>
              <span className="min-w-0 truncate" title={node.componentId}>
                {node.componentId}
              </span>
              <TraceNodeLocator
                compact
                canvasId={canvasId}
                target={{
                  id: node.componentId,
                  type: node.componentType,
                  name: node.componentName,
                }}
              />
            </>
          ) : null}
        </div>
      ),
    }
  })

  return (
    <div
      className={
        compact
          ? 'max-w-full overflow-hidden'
          : 'rounded-radius-md border border-line bg-surface p-space-md'
      }
    >
      <RuntimeTimeline
        items={items}
        expandedKeys={expandedKeys}
        onExpand={onExpand}
        line={compact ? 'dashed' : 'solid'}
        compact={compact}
      />
    </div>
  )
}
