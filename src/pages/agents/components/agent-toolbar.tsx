import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CollectionView } from '@/components/patterns'
import { FilterToolbar } from '@/components/patterns/filter-toolbar'
import { useOwnerFilter } from '@/hooks/use-owner-filter'
import {
  AgentCanvasType,
  COMPILATION_GROUP,
  type AgentTagCount,
} from '@/types/agent'
import { storedLabel, typeName } from '../agent-identity'
import {
  AGENT_SORTS,
  AGENT_TIMES,
  isAgentKind,
  type AgentSort,
  type AgentTimeFormat,
} from '../agent-list-params'
import type { useAgentListState } from '../hooks/use-agent-list-state'

const TIME_LABELS: Record<AgentTimeFormat, string> = {
  relative: 'agents.relativeTime',
  compact: 'agents.compactTime',
  detailed: 'agents.detailedTime',
}

/** Search, type, owner, tags, order and view of the agents list. */
export function AgentToolbar({
  list,
  tagCounts,
  view,
  onViewChange,
}: {
  list: ReturnType<typeof useAgentListState>
  /** Every tag the reader's agents carry, from the tags endpoint. */
  tagCounts: AgentTagCount[]
  view: CollectionView
  onViewChange: (view: CollectionView) => void
}) {
  const { t } = useTranslation()
  const owner = useOwnerFilter(list.owners)

  // The service has no list of the labels stored with agents: offer those
  // that came by, and the one the address asks for.
  const [labels, setLabels] = useState<string[]>([])
  const known = new Set(labels)
  for (const label of [...list.type, ...list.agents.map(storedLabel)])
    if (label && !isAgentKind(label)) known.add(label)
  if (known.size > labels.length) setLabels([...known])

  const tags = new Map(tagCounts.map(({ tag, count }) => [tag, count]))
  for (const tag of list.tags) if (!tags.has(tag)) tags.set(tag, 0)

  return (
    <FilterToolbar
      search={{
        value: list.search.text,
        onChange: list.search.setText,
        onComposingChange: list.search.setComposing,
        placeholder: t('agents.searchPlaceholder'),
      }}
      filters={[
        {
          key: 'type',
          label: t('agents.type'),
          selection: 'single',
          value: list.type,
          options: [
            AgentCanvasType.AGENT,
            AgentCanvasType.PIPELINE,
            COMPILATION_GROUP,
            ...labels,
          ].map((value) => ({ value, label: typeName(t, value) })),
        },
        owner,
        // Last: its choices arrive after the page, and nothing moves for them.
        {
          key: 'tags',
          label: t('agents.tags'),
          value: list.tags,
          options: [...tags].map(([tag, count]) => ({
            value: tag,
            label: tag,
            count,
          })),
        },
      ]}
      onFilterChange={(key, value) =>
        list.change(
          key === 'type'
            ? { type: value }
            : key === 'owner'
              ? { owners: value }
              : { tags: value },
        )
      }
      onClearFilters={list.clearFilters}
      sort={{
        value: list.sort,
        onChange: (value) => list.change({ sort: value as AgentSort }),
        options: (Object.keys(AGENT_SORTS) as AgentSort[]).map((value) => ({
          value,
          label: t(`agents.sort.${value}`),
        })),
      }}
      display={[
        {
          key: 'time',
          label: t('agents.timeFormat'),
          value: list.time,
          onChange: (value) => list.setTime(value as AgentTimeFormat),
          options: AGENT_TIMES.map((value) => ({
            value,
            label: t(TIME_LABELS[value]),
          })),
        },
      ]}
      view={{ value: view, onChange: onViewChange }}
      resultLabel={
        list.isLoading
          ? undefined
          : t('agents.showResults', { count: list.total })
      }
    />
  )
}
