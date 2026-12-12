import { Badge, badgeLook } from '@/components/ui/badge'
import { RuntimeTimeline, type RuntimeTimelineItem } from './runtime-timeline'
import {
  type RuntimeThoughtChainNode,
  resolveRuntimeThoughtNodeName,
} from '../thought-chain-utils'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ACTION_BADGE_MAP,
  RuntimeStatusBadge,
  RuntimeThoughtPayload,
  getActionIcon,
  summarizeValue,
} from './runtime-thought-chain-parts'

interface RuntimeThoughtChainProps {
  nodes: RuntimeThoughtChainNode[]
  compact?: boolean
}

const formatElapsedTime = (elapsedTime?: number) => {
  if (elapsedTime === undefined || elapsedTime < 0.000001) {
    return undefined
  }

  return `${Number(elapsedTime.toFixed(3))}s`
}

export function RuntimeThoughtChain({
  nodes,
  compact = false,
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
    const hasContent = [
      node.inputs,
      node.outputs,
      node.thoughts,
      node.error,
    ].some((value) => value != null && value !== '')
    const inputSummary = summarizeValue(node.inputs, '', t)
    const outputSummary = summarizeValue(node.outputs, '', t)
    const ActionIcon = getActionIcon(node.actionKind)

    return {
      key: node.key,
      title: (
        <span className="flex min-w-0 items-center gap-space-xs">
          <Badge
            {...badgeLook(ACTION_BADGE_MAP[node.actionKind])}
            className="shrink-0"
          >
            {t(node.actionLabelKey)}
          </Badge>
          <span className="min-w-0 truncate text-sm font-medium text-fg">
            {resolveRuntimeThoughtNodeName(node, t)}
          </span>
          {elapsed ? (
            <span className="shrink-0 text-xs text-fg-subtle">{elapsed}</span>
          ) : null}
        </span>
      ),
      description: (
        <div className="space-y-space-xs text-xs text-fg-muted">
          <div className="flex min-w-0 flex-wrap items-center gap-space-xs">
            <RuntimeStatusBadge status={node.status} />
            {node.componentType && !compact ? (
              <span>{node.componentType}</span>
            ) : null}
          </div>
          {inputSummary && outputSummary ? (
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
        <div className="space-y-space-sm">
          <RuntimeThoughtPayload
            label={t('agent.runtimePanel.thoughtChain.thoughts')}
            value={node.thoughts}
          />
          <RuntimeThoughtPayload
            label={t('agent.runtime.input')}
            value={node.inputs}
          />
          <RuntimeThoughtPayload
            label={t('agent.runtime.output')}
            value={node.outputs}
          />
          <RuntimeThoughtPayload
            label={t('agent.runtimePanel.thoughtChain.error')}
            value={node.error}
            tone="error"
          />
        </div>
      ) : undefined,
      footer: compact ? undefined : (
        <div className="flex min-w-0 flex-wrap items-center gap-space-xs text-xs text-fg-subtle">
          <span>
            {t('agent.runtimePanel.thoughtChain.eventCount', {
              count: node.eventCount,
            })}
          </span>
          {node.componentType ? (
            <span className="max-w-full truncate">{node.componentId}</span>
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
