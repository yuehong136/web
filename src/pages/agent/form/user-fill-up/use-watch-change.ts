import { useEffect, useRef } from 'react'
import type { FieldValues, UseFormReturn } from 'react-hook-form'
import { useWatch } from 'react-hook-form'
import useGraphStore from '../../store'
import {
  normalizeBeginInputsForEditor,
  serializeBeginInputsForStore,
} from '../begin/utils'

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
      inputs?: ReturnType<typeof normalizeBeginInputsForEditor>
    }
    const inputs = serializeBeginInputsForStore(nextValues.inputs || [])

    updateNodeForm(id, {
      ...nextValues,
      inputs,
      outputs: inputs,
    })
  }, [form, id, isDirty, updateNodeForm, values])
}
