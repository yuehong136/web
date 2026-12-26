import { useEffect, useRef } from 'react'
import type { FieldValues, UseFormReturn } from 'react-hook-form'
import { useWatch } from 'react-hook-form'
import { normalizeOperatorFormForStore } from '../../operators/normalizers'
import { AgentDialogueMode, Operator } from '../../constant'
import useGraphStore from '../../store'
import {
  buildBeginWebhookOutputs,
  normalizeBeginInputsForEditor,
  serializeBeginInputsForStore,
} from './utils'

export function useWatchFormChange<
  TFieldValues extends FieldValues = FieldValues,
>(id?: string, form?: UseFormReturn<TFieldValues>) {
  const values = useWatch({ control: form?.control })
  const updateNodeForm = useGraphStore((state) => state.updateNodeForm)
  const isDirty = form?.formState.isDirty
  // Opening the form is not an edit; going back to the defaults later is.
  const editedNodeId = useRef<string>(undefined)

  useEffect(() => {
    if (isDirty) editedNodeId.current = id
    if (!id || !form || editedNodeId.current !== id) {
      return
    }

    const nextValues = form.getValues() as Record<string, unknown> & {
      mode?: string
      inputs?: ReturnType<typeof normalizeBeginInputsForEditor>
      schema?: Parameters<typeof buildBeginWebhookOutputs>[0]
    }

    updateNodeForm(id, {
      ...normalizeOperatorFormForStore(Operator.Begin, nextValues),
      inputs: serializeBeginInputsForStore(nextValues.inputs || []),
      outputs:
        nextValues.mode === AgentDialogueMode.Webhook
          ? buildBeginWebhookOutputs(nextValues.schema)
          : {},
    })
  }, [form, id, isDirty, updateNodeForm, values])
}
