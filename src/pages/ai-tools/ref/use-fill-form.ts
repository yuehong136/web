import { useState } from 'react'
import {
  fillOutcome,
  isFilled,
  mergeAIFields,
  undoAIFill,
  type FillFields,
} from './merge-ai-fields'

interface FillFormState {
  fields: FillFields
  /** Keys added in the JSON view that are no field of the document. */
  extra: Record<string, unknown>
  /** The JSON as it is being typed; without it the view follows the fields. */
  json: string | null
  jsonInvalid: boolean
  /** The fields as they were before the last AI fill, for its undo. */
  beforeAI: FillFields | null
  /** The last AI answer held nothing for this form. */
  nothingFromAI: boolean
}

const asText = (value: unknown) => {
  if (value === null || value === undefined) return ''
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

function parseObject(text: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(text)
    return typeof parsed === 'object' &&
      parsed !== null &&
      !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

/** The values of one document, edited as fields, as JSON or by AI. */
export function useFillForm(placeholders: Record<string, string>) {
  const [state, setState] = useState<FillFormState>(() => ({
    fields: Object.fromEntries(
      Object.keys(placeholders).map((key) => [key, { value: '' }]),
    ),
    extra: {},
    json: null,
    jsonInvalid: false,
    beforeAI: null,
    nothingFromAI: false,
  }))

  const { fields, extra } = state
  const values = Object.fromEntries(
    Object.entries(fields).map(([key, field]) => [key, field.value]),
  )

  /** A change of the fields replaces the JSON text that was being typed. */
  const change = (next: (current: FillFormState) => Partial<FillFormState>) =>
    setState((current) => ({
      ...current,
      json: null,
      jsonInvalid: false,
      ...next(current),
    }))

  return {
    fields,
    values,
    keys: Object.keys(fields),
    filledCount: Object.values(values).filter(isFilled).length,
    /** Everything the document is generated from. */
    data: { ...values, ...extra },
    json: state.json ?? JSON.stringify({ ...values, ...extra }, null, 2),
    jsonInvalid: state.jsonInvalid,
    outcome: state.beforeAI ? fillOutcome(fields, state.beforeAI) : null,
    nothingFromAI: state.beforeAI !== null && state.nothingFromAI,

    edit: (key: string, value: string) =>
      change(({ fields }) => {
        const { suggestion } = fields[key]
        return {
          fields: {
            ...fields,
            [key]:
              suggestion === undefined || suggestion === value
                ? { value }
                : { value, suggestion },
          },
        }
      }),

    editJson: (json: string) => {
      const parsed = parseObject(json)
      setState((current) => {
        if (!parsed) return { ...current, json, jsonInvalid: true }
        const rest = { ...parsed }
        const next = Object.fromEntries(
          Object.entries(current.fields).map(([key, field]) => {
            const value = asText(parsed[key])
            delete rest[key]
            return [key, value === field.value ? field : { value }]
          }),
        )
        return {
          ...current,
          fields: next,
          extra: rest,
          json,
          jsonInvalid: false,
        }
      })
    },

    /** What came back is merged into the fields as they are by then. */
    applyAI: (answer: Record<string, string>) =>
      change(({ fields }) => {
        const merged = mergeAIFields(fields, answer)
        const { filled, differ } = fillOutcome(merged, fields)
        return {
          fields: merged,
          beforeAI: fields,
          nothingFromAI: filled + differ === 0,
        }
      }),

    takeSuggestion: (key: string) =>
      change(({ fields }) => ({
        fields: {
          ...fields,
          [key]: { value: fields[key].suggestion ?? '', ai: true },
        },
      })),

    dismissSuggestion: (key: string) =>
      change(({ fields }) => ({
        fields: { ...fields, [key]: { value: fields[key].value } },
      })),

    undoAI: () =>
      change(({ fields, beforeAI }) => ({
        fields: beforeAI ? undoAIFill(fields, beforeAI) : fields,
        beforeAI: null,
      })),

    /** Returns the way back, which keeps what has been typed since. */
    clear: () => {
      change(({ fields }) => ({
        fields: Object.fromEntries(
          Object.keys(fields).map((key) => [key, { value: '' }]),
        ),
        extra: {},
        beforeAI: null,
      }))
      return () =>
        change((current) => ({
          fields: Object.fromEntries(
            Object.entries(current.fields).map(([key, field]) => [
              key,
              isFilled(field.value) ? field : fields[key],
            ]),
          ),
          extra: { ...extra, ...current.extra },
          beforeAI: current.beforeAI ?? state.beforeAI,
        }))
    },
  }
}

export type FillForm = ReturnType<typeof useFillForm>
