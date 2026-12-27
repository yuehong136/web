import merge from 'lodash/merge'
import omitBy from 'lodash/omitBy'
import pick from 'lodash/pick'
import { useMemo } from 'react'
import { useFormBinding } from './use-form-binding'
import type { RAGFlowNodeType } from '../types'

function isEmptyValue(value: unknown) {
  if (value == null) {
    return true
  }

  if (Array.isArray(value)) {
    return value.length === 0
  }

  if (typeof value === 'object') {
    return Object.keys(value).length === 0
  }

  return false
}

const NONE: readonly string[] = []

/**
 * The saved values of a node over the defaults. The keys inside the `named`
 * fields are names the user gave: a default merged into those would come back
 * under its old name beside the new one.
 */
export function useFormValues(
  defaultValues: Record<string, unknown>,
  node?: RAGFlowNodeType,
  named = NONE,
) {
  const binding = useFormBinding()

  const values = useMemo(() => {
    const formData = binding?.formData ?? node?.data?.form

    if (isEmptyValue(formData)) {
      return defaultValues
    }

    // Pipeline drafts have already gone through the operator normalizer.
    // Merge by field so a shorter list cannot inherit a default suffix.
    if (binding?.registerDraft) return { ...defaultValues, ...formData }

    return {
      ...merge({}, defaultValues, formData),
      ...omitBy(pick(formData, named), isEmptyValue),
    }
  }, [
    binding?.formData,
    binding?.registerDraft,
    defaultValues,
    named,
    node?.data?.form,
  ])

  return values
}
