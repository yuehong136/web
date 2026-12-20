import get from 'lodash/get.js'
import type { ReactNode } from 'react'
import { useCallback, useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import type { VariableOptionGroup } from '@/components/prompt-editor/types'
import { splitVariableReference } from '@/components/prompt-editor/utils'
import { filterQueryVariableOptionGroupsByTypes } from '../form/components/query-variable-utils'
import { structuredFields } from '../utils/structured-variables'
import { AgentStructuredOutputField, Operator } from '../constant'
import useGraphStore from '../store'

function getNodeId(value: string) {
  return splitVariableReference(value).at(0)
}

function getStructuredField(value?: string) {
  return splitVariableReference(value).at(1) || ''
}

function getStructuredBaseValue(value?: string) {
  const nodeId = getNodeId(value || '')
  return nodeId ? `${nodeId}@${AgentStructuredOutputField}` : ''
}

export function useExpandedVariableOptions(
  groups: VariableOptionGroup[],
  types?: string[],
) {
  const values = useMemo(
    () =>
      new Set(
        groups.flatMap((group) => group.options.map((option) => option.value)),
      ),
    [groups],
  )

  // Observe the relevant schemas, not node positions or unrelated editor changes.
  const schemas = useGraphStore(
    useShallow((state) => {
      const result = new Map<string, unknown>()
      for (const node of state.nodes) {
        if (node.data.label !== Operator.Agent) continue
        const value = `${node.id}@${AgentStructuredOutputField}`
        if (!values.has(value)) continue
        const schema = node.data.form?.outputs?.[AgentStructuredOutputField]
        if (schema) result.set(value, schema)
      }
      return result
    }),
  )
  return useMemo(
    () => filterQueryVariableOptionGroupsByTypes(groups, types, schemas),
    [groups, types, schemas],
  )
}

export function useGetStructuredOutputByValue() {
  const getNode = useGraphStore((state) => state.getNode)

  const getStructuredOutput = useCallback(
    (value: string) => {
      const node = getNode(getNodeId(value))
      const structuredOutput = get(
        node,
        `data.form.outputs.${AgentStructuredOutputField}`,
      )
      return structuredOutput
    },
    [getNode],
  )

  return getStructuredOutput
}

export function useFindAgentStructuredOutputLabel() {
  const getOperatorTypeFromId = useGraphStore(
    (state) => state.getOperatorTypeFromId,
  )

  const findAgentStructuredOutputLabel = useCallback(
    (
      value: string,
      options: Array<{
        label: string
        value: string
        parentLabel?: string | ReactNode
        icon?: ReactNode
      }>,
    ) => {
      const fields = splitVariableReference(value)
      if (
        getOperatorTypeFromId(fields.at(0)) === Operator.Agent &&
        fields.at(1)?.startsWith(AgentStructuredOutputField)
      ) {
        const baseValue = getStructuredBaseValue(value)
        const agentOption = options.find((x) => x.value === baseValue)
        const jsonSchemaFields = fields
          .at(1)
          ?.slice(AgentStructuredOutputField.length)

        return {
          ...agentOption,
          label: (agentOption?.label ?? '') + jsonSchemaFields,
          value: value,
        }
      }
      return undefined
    },
    [getOperatorTypeFromId],
  )

  return findAgentStructuredOutputLabel
}

export function useFindAgentStructuredOutputTypeByValue() {
  const getOperatorTypeFromId = useGraphStore(
    (state) => state.getOperatorTypeFromId,
  )
  const filterStructuredOutput = useGetStructuredOutputByValue()

  return useCallback(
    (value?: string) => {
      if (!value || getOperatorTypeFromId(getNodeId(value)) !== Operator.Agent)
        return undefined
      const root = {
        value: getStructuredBaseValue(value),
        label: AgentStructuredOutputField,
      }
      if (!value.startsWith(root.value + '.')) return undefined
      return structuredFields(root, filterStructuredOutput(value)).find(
        (field) => field.value === value,
      )?.type
    },
    [filterStructuredOutput, getOperatorTypeFromId],
  )
}

export function useFindAgentStructuredOutputLabelByValue() {
  const getNode = useGraphStore((state) => state.getNode)

  const findAgentStructuredOutputLabel = useCallback(
    (value?: string) => {
      if (value) {
        const operatorName = getNode(getNodeId(value ?? ''))?.data.name
        const structuredField = getStructuredField(value)
        if (operatorName) {
          return structuredField
            ? operatorName + ' / ' + structuredField
            : operatorName
        }
      }
      return ''
    },
    [getNode],
  )

  return findAgentStructuredOutputLabel
}
