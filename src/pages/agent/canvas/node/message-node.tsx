import { memo } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import { MessageSquare } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import type { IMessageNode } from '../../types'
import { NodeHandleId } from '../../constant'
import { LeftEndHandle } from './handle'
import NodeHeader from './node-header'
import { NodeWrapper } from './node-wrapper'
import { ToolBar } from './toolbar'
import { needsSingleStepDebugging, showCopyIcon } from '../../utils'
import { useGetVariableLabelOrTypeByValue } from '../../hooks/use-get-begin-query'
import useGraphStore from '../../store'
import { LabelCard } from './card'
import { SummaryList } from './summary-list'
import { VariableDisplay } from './variable-display'

function InnerMessageNode({ id, data, selected }: NodeProps<IMessageNode>) {
  const { t } = useTranslation()
  const messages = Array.isArray(data.form?.content) ? data.form.content : []
  const { getLabel } = useGetVariableLabelOrTypeByValue({ nodeId: id })
  const hasDownstream = useGraphStore((state) => state.hasDownstreamNode(id))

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
        {hasDownstream && (
          <Handle
            id={NodeHandleId.Start}
            type="source"
            position={Position.Right}
            isConnectable={false}
            className="!size-2 !border-none !bg-accent-solid"
          />
        )}
        <NodeHeader
          id={id}
          name={data.name}
          label={data.label}
          icon={<MessageSquare />}
        />
        <SummaryList
          items={messages}
          empty={<LabelCard>{t('flow.noContent', 'No content')}</LabelCard>}
          renderItem={(message, index, { withDivider }) => (
            <section
              key={`${id}-message-${index}`}
              className={cn(
                withDivider && 'border-t border-line-subtle pt-space-sm',
              )}
            >
              <LabelCard>
                <VariableDisplay content={message} getLabel={getLabel} />
              </LabelCard>
            </section>
          )}
        />
      </NodeWrapper>
    </ToolBar>
  )
}

export const MessageNode = memo(InnerMessageNode)
