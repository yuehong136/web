import { useTranslation } from 'react-i18next'
import { BookOpen, Tag } from 'lucide-react'
import {
  EntityAvatar,
  ResourceCard,
  ResourceGrid,
  ResourceList,
  ResourceListHeader,
  ResourceRow,
  StatusDot,
  type CollectionView,
  type ResourceItemProps,
} from '@/components/patterns'
import { ListTime } from '@/components/patterns/list-time'
import {
  ResourceChip,
  ResourceCreateCard,
} from '@/components/patterns/resource-card'
import { isPipelineFlow, resolveLocalizedText } from '@/lib/agent-entry'
import { CompilationGroupItem } from './compilation-group-item'
import {
  COMPILATION_GROUP,
  type AgentCatalogItem,
  type AgentFlow,
} from '@/types/agent'
import { flowTypeName, isOwnAgent } from '../agent-identity'
import type { AgentTimeFormat } from '../agent-list-params'
import { splitAgentTags } from '../tag-utils'
import { AgentActions, type AgentActionProps } from './agent-actions'
import './agent-collection.css'

/** Published or draft, when the response says so. */
function AgentReleaseStatus({ flow }: { flow: AgentFlow }) {
  const { t } = useTranslation()
  const published =
    flow.release ??
    (flow.release_time === undefined ? undefined : flow.release_time !== null)
  if (published === undefined) return null
  return (
    <StatusDot
      tone={published ? 'success' : 'neutral'}
      label={t(published ? 'agents.published' : 'agents.draft')}
    />
  )
}

/** Tags and linked knowledge bases as card chips. Without any the line stays,
 * so every card is as tall as the one shown while loading. */
function agentChips(flow: AgentFlow, linked: (count: number) => string) {
  const tags = splitAgentTags(flow.tags)
  const datasets = flow.datasets?.length ?? 0
  if (!tags.length && !datasets)
    return <span aria-hidden="true" className="h-5.5" />
  return (
    <>
      {datasets ? (
        <ResourceChip
          icon={<BookOpen aria-hidden="true" className="text-avatar-5-fg" />}
        >
          {linked(datasets)}
        </ResourceChip>
      ) : null}
      {tags.map((tag) => (
        <span key={tag} title={tag} className="flex max-w-full min-w-0">
          <ResourceChip icon={<Tag aria-hidden="true" />}>{tag}</ResourceChip>
        </span>
      ))}
    </>
  )
}

/** Who edited the agent last, and when. */
function LastEdit({
  flow,
  own,
  timeFormat,
}: {
  flow: AgentCatalogItem
  own?: boolean
  timeFormat: AgentTimeFormat
}) {
  const { t } = useTranslation()
  // The service names the owner; it does not say who made the last change.
  const owner = own ? t('common.ownerSelf') : flow.nickname
  return (
    <span className="flex min-w-0 items-center gap-space-xs">
      {owner ? (
        <>
          <span className="sr-only">{t('common.owner')}</span>
          <EntityAvatar
            name={flow.nickname || owner}
            src={flow.tenant_avatar}
            seed={flow.tenant_id}
            size="2xs"
            shape="circle"
          />
          <span className="truncate">{owner}</span>
          <span aria-hidden="true">·</span>
        </>
      ) : null}
      <span className="sr-only">{t('agents.lastEdited')}</span>
      <ListTime
        className="shrink-0"
        value={flow.update_time}
        format={timeFormat}
        fallback={<span>{t('agents.noUpdateTime')}</span>}
      />
    </span>
  )
}

interface AgentCollectionProps extends Omit<
  AgentActionProps,
  'flow' | 'onEditTags'
> {
  agents: AgentCatalogItem[]
  onOpenGroup: (id: string) => void
  view: CollectionView
  timeFormat: AgentTimeFormat
  /** Only the owner may change an agent. */
  currentUserId?: string
  onEditTags?: (flow: AgentFlow) => void
  /** Ends the grid with a "new agent" card. */
  onCreate?: () => void
}

/** The current page of agents and pipelines as cards or rows. */
export function AgentCollection({
  agents,
  view,
  timeFormat,
  currentUserId,
  onEditTags,
  onOpenGroup,
  onCreate,
  ...actions
}: AgentCollectionProps) {
  const { t } = useTranslation()
  const item = (flow: AgentFlow): ResourceItemProps => {
    const title = resolveLocalizedText(flow.title, t('agents.unnamedAgent'))
    const own = isOwnAgent(flow, currentUserId)
    return {
      name: title,
      description:
        resolveLocalizedText(flow.description, '') || t('agents.noDescription'),
      avatar: {
        src: flow.avatar,
        seed: flow.id,
        badge: isPipelineFlow(flow) ? 'workflow' : 'agent',
      },
      status: <AgentReleaseStatus flow={flow} />,
      meta: <LastEdit flow={flow} own={own} timeFormat={timeFormat} />,
      onOpen: () => actions.onOpen(flow),
      actions: (
        <AgentActions
          flow={flow}
          title={title}
          {...actions}
          onChat={isPipelineFlow(flow) ? undefined : actions.onChat}
          // The service refuses these for somebody else's agent.
          onRename={own === false ? undefined : actions.onRename}
          onDelete={own === false ? undefined : actions.onDelete}
          onDuplicate={own ? actions.onDuplicate : undefined}
          onEditTags={own ? onEditTags : undefined}
        />
      ),
    }
  }

  const groupItem = (
    flow: Extract<AgentCatalogItem, { type: typeof COMPILATION_GROUP }>,
  ) => {
    const own = isOwnAgent(flow, currentUserId)
    return (
      <CompilationGroupItem
        key={'group-' + flow.id}
        group={flow}
        own={own}
        onOpen={() => onOpenGroup(flow.id)}
        view={view}
        meta={<LastEdit flow={flow} own={own} timeFormat={timeFormat} />}
      />
    )
  }

  if (view === 'grid')
    return (
      <ResourceGrid label={t('agents.center')}>
        {agents.map((flow) =>
          flow.type === COMPILATION_GROUP ? (
            groupItem(flow)
          ) : (
            <ResourceCard
              key={flow.id}
              {...item(flow)}
              eyebrow={flowTypeName(t, flow)}
              chips={agentChips(flow, (count) =>
                t('agents.knowledgeLinked', { count }),
              )}
            />
          ),
        )}
        {onCreate ? (
          <ResourceCreateCard
            label={t('agents.createAsset')}
            description={t('agents.createCardDescription')}
            onClick={onCreate}
          />
        ) : null}
      </ResourceGrid>
    )
  return (
    <ResourceList
      label={t('agents.center')}
      header={
        <ResourceListHeader
          name={
            <span className="flex gap-space-base">
              <span className="min-w-0 flex-1 truncate">
                {t('common.name')}
              </span>
              <span className="agent-type">{t('agents.type')}</span>
            </span>
          }
          status={t('agents.status')}
          meta={
            <span className="agent-edited">
              {t('common.owner')} · {t('agents.lastEdited')}
            </span>
          }
        />
      }
    >
      {agents.map((flow) => {
        if (flow.type === COMPILATION_GROUP) return groupItem(flow)
        const row = item(flow)
        const type = flowTypeName(t, flow)
        return (
          <ResourceRow
            key={flow.id}
            {...row}
            meta={<div className="agent-edited">{row.meta}</div>}
            activity={
              <span
                className="agent-type truncate text-xs text-fg-muted"
                title={type}
              >
                {type}
              </span>
            }
            caption={
              <>
                <span className="truncate">{type}</span>
                {row.meta}
              </>
            }
          />
        )
      })}
    </ResourceList>
  )
}
