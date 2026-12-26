import { memo, useMemo } from 'react'
import type { NodeProps } from '@xyflow/react'
import { Position } from '@xyflow/react'
import { Database } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useKnowledgeBasesById } from '@/hooks/use-knowledge-by-id'
import { useAllMemoryList } from '@/hooks/use-memory-list'
import { cn } from '@/lib/utils'
import { NodeHandleId, RetrievalFrom } from '../../constant'
import type { IRetrievalNode } from '../../types'
import { CommonHandle, LeftEndHandle } from './handle'
import { RightHandleStyle } from './handle-icon'
import { LabelCard } from './card'
import NodeHeader from './node-header'
import { NodeWrapper } from './node-wrapper'
import { SummaryList } from './summary-list'
import { ToolBar } from './toolbar'
import { needsSingleStepDebugging, showCopyIcon } from '../../utils'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { Skeleton } from '@/components/ui/skeleton'

type RetrievalItem = { id: string; name: string; avatar?: string | null }

function RetrievalSummary({
  itemIds,
  items,
  isLoading,
  isMemoryMode,
}: {
  itemIds: string[]
  items: RetrievalItem[]
  isLoading: boolean
  isMemoryMode: boolean
}) {
  const { t } = useTranslation()
  const itemMap = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
  )
  return (
    <SummaryList
      items={itemIds}
      empty={
        <LabelCard>
          {isMemoryMode
            ? t('flow.selectMemories', 'Select memories')
            : t('flow.selectKnowledgeBases', 'Select datasets')}
        </LabelCard>
      }
      renderItem={(itemId, index, { withDivider }) => {
        const item = itemMap.get(itemId)
        const label = item?.name || itemId

        return (
          <div
            key={`${itemId}-${index}`}
            className={cn(
              'flex items-center gap-space-sm px-space-sm py-space-sm',
              withDivider && 'border-t border-line-subtle',
            )}
          >
            <EntityAvatar
              name={label}
              src={item?.avatar ?? undefined}
              seed={itemId}
              size="sm"
              kind={isMemoryMode ? 'memory' : 'knowledge'}
              tone="kind"
            />
            <span className="min-w-0 flex-1 truncate text-sm text-fg">
              {/* An id stands in only for something that cannot be read. */}
              {item || !isLoading ? label : <Skeleton className="w-20" />}
            </span>
          </div>
        )
      }}
    />
  )
}

function MemoryRetrievalSummary({ itemIds }: { itemIds: string[] }) {
  const query = useAllMemoryList()
  return (
    <RetrievalSummary
      itemIds={itemIds}
      items={query.data?.memory_list ?? []}
      isLoading={query.isLoading}
      isMemoryMode
    />
  )
}

function DatasetRetrievalSummary({ itemIds }: { itemIds: string[] }) {
  const { knowledgeBases, isLoading } = useKnowledgeBasesById(itemIds)
  return (
    <RetrievalSummary
      itemIds={itemIds}
      items={knowledgeBases}
      isLoading={isLoading}
      isMemoryMode={false}
    />
  )
}

function InnerRetrievalNode({
  id,
  data,
  isConnectable,
  selected,
}: NodeProps<IRetrievalNode>) {
  const form = (data.form ?? {}) as {
    retrieval_from?: string
    memory_ids?: string[]
    dataset_ids?: string[]
    kb_ids?: string[]
  }
  const isMemoryMode = form.retrieval_from === RetrievalFrom.Memory
  const itemIds = isMemoryMode
    ? (form.memory_ids ?? [])
    : (form.dataset_ids ?? form.kb_ids ?? [])

  return (
    <ToolBar
      selected={selected}
      id={id}
      label={data.label}
      showRun={needsSingleStepDebugging(data.label)}
      showCopy={showCopyIcon(data.label)}
    >
      <NodeWrapper selected={selected} id={id}>
        <LeftEndHandle nodeId={id} />
        <CommonHandle
          type="source"
          position={Position.Right}
          isConnectable={isConnectable}
          id={NodeHandleId.Start}
          style={RightHandleStyle}
          isConnectableEnd={false}
          nodeId={id}
        />
        <NodeHeader
          id={id}
          name={data.name}
          label={data.label}
          icon={<Database />}
        />
        {isMemoryMode ? (
          <MemoryRetrievalSummary itemIds={itemIds} />
        ) : (
          <DatasetRetrievalSummary itemIds={itemIds} />
        )}
      </NodeWrapper>
    </ToolBar>
  )
}

export const RetrievalNode = memo(InnerRetrievalNode)
