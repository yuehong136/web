import { memo, useMemo } from 'react'
import type { NodeProps } from '@xyflow/react'
import { Position } from '@xyflow/react'
import {
  AlignLeft,
  FileUp,
  Hash,
  ListChecks,
  Paperclip,
  ToggleLeft,
  Type,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { BeginQueryType, NodeHandleId } from '../../constant'
import { normalizeBeginInputsForEditor } from '../../form/begin/utils'
import { isRetiredWorkflowInputType } from '../../utils/workflow-input-types'
import { LabelCard } from './card'
import { CommonHandle } from './handle'
import { RightHandleStyle } from './handle-icon'
import NodeHeader from './node-header'
import { NodeWrapper } from './node-wrapper'
import { SummaryList } from './summary-list'

const FileInputIconMap = {
  [BeginQueryType.Line]: Type,
  [BeginQueryType.Paragraph]: AlignLeft,
  [BeginQueryType.Options]: ListChecks,
  [BeginQueryType.File]: Paperclip,
  [BeginQueryType.Integer]: Hash,
  [BeginQueryType.Boolean]: ToggleLeft,
} as const

function InnerFileNode({ id, data, selected }: NodeProps) {
  const { t } = useTranslation()
  const form = (data.form ?? {}) as {
    inputs?: unknown
  }
  const inputs = useMemo(
    () => normalizeBeginInputsForEditor(form.inputs),
    [form.inputs],
  )

  return (
    <NodeWrapper selected={selected} id={id}>
      <CommonHandle
        type="source"
        position={Position.Right}
        id={NodeHandleId.Start}
        style={RightHandleStyle}
        nodeId={id}
      />
      <NodeHeader
        id={id}
        name={data.name as string}
        label={data.label as string}
        icon={<FileUp />}
      />
      <SummaryList
        items={inputs}
        empty={
          <LabelCard>{t('flow.noInputs', 'No inputs configured')}</LabelCard>
        }
        renderItem={(input, index, { withDivider }) => {
          const Icon =
            FileInputIconMap[input.type as keyof typeof FileInputIconMap] ||
            Type

          return (
            <div
              key={`${input.key || input.name || 'input'}-${index}`}
              className={cn(
                'flex items-center gap-space-sm px-space-sm py-space-sm',
                withDivider && 'border-t border-line-subtle',
              )}
            >
              <Icon className="size-3.5 shrink-0 text-fg-muted" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm text-fg">
                  {input.name ||
                    input.key ||
                    t('common.unassigned', 'Unassigned')}
                </div>
                {input.key && input.key !== input.name ? (
                  <div className="truncate text-fg-muted">{input.key}</div>
                ) : null}
              </div>
              <span className="shrink-0 text-fg-subtle">
                {isRetiredWorkflowInputType(input.type)
                  ? t('flow.retiredInputType')
                  : input.optional
                    ? t('flow.optional', 'Optional')
                    : t('common.required', 'Required')}
              </span>
            </div>
          )
        }}
      />
    </NodeWrapper>
  )
}

export const FileNode = memo(InnerFileNode)
