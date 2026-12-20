import { BeginQueryType } from '../constant'
import { getOrderedBeginInputEntries } from '../utils/begin-input-order'
import {
  isRetiredWorkflowInputType,
  jsonInputText,
  parseJsonInput,
} from '../utils/workflow-input-types'
import type { AgentShareInputField, AgentShareSummary } from '@/types/agent'

export type ShareFormValue = string | number | boolean | unknown[]
export type ShareFormValues = Record<string, ShareFormValue>

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null
}

export function getShareInputEntries(inputs?: AgentShareSummary['inputs']) {
  return getOrderedBeginInputEntries(inputs).map(([key, field]) => ({
    key,
    field: {
      ...field,
      key: field.key || key,
      label: field.label || field.name || key,
      name: field.name || field.label || key,
    },
  }))
}

// Widget query parameters arrive as strings. In particular, "false" must
// stay unchecked and must not turn into a truthy string on first submit.
const asBoolean = (value: unknown) =>
  value === true ||
  value === 1 ||
  (typeof value === 'string' && /^(true|1)$/i.test(value.trim()))

export function getDefaultShareInputValue(
  field: AgentShareInputField,
  preset?: string,
): ShareFormValue {
  const value = preset ?? field.value
  if (field.type === BeginQueryType.Boolean) return asBoolean(value)
  if (field.type === BeginQueryType.Object) {
    return jsonInputText(value)
  }
  if (value != null && (typeof value !== 'object' || Array.isArray(value)))
    return value

  switch (field.type) {
    case BeginQueryType.Integer:
      return ''
    case BeginQueryType.File:
      return []
    case BeginQueryType.Options:
      return Array.isArray(field.options) && field.options.length > 0
        ? String(field.options[0])
        : ''
    default:
      return ''
  }
}

export function buildInitialShareValues(
  inputs?: AgentShareSummary['inputs'],
  presetData: Record<string, string> = {},
): ShareFormValues {
  return Object.fromEntries(
    getShareInputEntries(inputs)
      .filter(({ field }) => !isRetiredWorkflowInputType(field.type))
      .map(({ key, field }) => [
        key,
        getDefaultShareInputValue(
          field,
          Object.hasOwn(presetData, key) ? presetData[key] : undefined,
        ),
      ]),
  )
}

export function buildShareInputsPayload(
  fields: AgentShareSummary['inputs'],
  values: ShareFormValues,
) {
  return Object.fromEntries(
    getShareInputEntries(fields)
      .filter(({ field }) => !isRetiredWorkflowInputType(field.type))
      .map(({ key, field }) => [
        key,
        {
          ...field,
          key: undefined,
          value:
            field.type === BeginQueryType.Object
              ? parseJsonInput(
                  values[key] ?? getDefaultShareInputValue(field),
                  !isRequiredShareInput(field),
                )
              : (values[key] ?? getDefaultShareInputValue(field)),
        },
      ]),
  )
}

export const isEmptyShareValue = (value: unknown) => {
  if (Array.isArray(value)) {
    return value.length === 0
  }
  return value === undefined || value === null || value === ''
}

export function formatShareInputSummary(values: ShareFormValues) {
  return Object.entries(values)
    .filter(([, value]) => !isEmptyShareValue(value))
    .map(([key, value]) => {
      if (Array.isArray(value)) {
        return `${key}: ${value
          .map((item) => {
            if (isRecord(item)) {
              return (
                item.name || item.filename || item.id || JSON.stringify(item)
              )
            }
            return String(item)
          })
          .join(', ')}`
      }

      return `${key}: ${String(value)}`
    })
    .join('\n')
}

export function isRequiredShareInput(field: AgentShareInputField) {
  return field.required !== false && !field.optional
}

export function isInvalidShareInput(
  field: AgentShareInputField,
  value: unknown,
) {
  const required = isRequiredShareInput(field)
  return field.type === BeginQueryType.Object
    ? parseJsonInput(value, !required) === undefined
    : required && isEmptyShareValue(value)
}
