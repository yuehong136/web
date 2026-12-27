import { memo } from 'react'
import type { NodeProps } from '@xyflow/react'
import { Operator } from '../../constant'
import type { IRagNode } from '../../types'
import { LLMLabelCard } from './card'
import { CompilerSummary } from './compiler-summary'
import { RagNode } from './index'

function InnerExtractorNode({ data, ...props }: NodeProps<IRagNode>) {
  const form = data.form as
    { llm_id?: string; compilation_template_group_ids?: unknown } | undefined
  return (
    <RagNode {...props} data={data}>
      <LLMLabelCard llmId={form?.llm_id} hasDefault />
      {data.label === Operator.Compiler && (
        <CompilerSummary value={form?.compilation_template_group_ids} />
      )}
    </RagNode>
  )
}

export const ExtractorNode = memo(InnerExtractorNode)
