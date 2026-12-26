/** One placeholder of the document while it is being filled in. */
export interface FillField {
  value: string
  /** The value came from AI and the user has not changed it since. */
  ai?: boolean
  /** What AI would write where the user already has something else. */
  suggestion?: string
}

export type FillFields = Record<string, FillField>

export const isFilled = (value: string | undefined): value is string =>
  Boolean(value?.trim())

/**
 * Puts an AI answer into the form without taking anything from the user:
 * empty fields and earlier AI values are filled, a different answer to
 * something the user typed waits as a suggestion, and fields the model left
 * out stay as they are.
 */
export function mergeAIFields(
  fields: FillFields,
  answer: Record<string, string>,
): FillFields {
  return Object.fromEntries(
    Object.entries(fields).map(([key, field]): [string, FillField] => {
      const proposed = answer[key]
      if (!isFilled(proposed)) return [key, field]
      if (proposed.trim() === field.value.trim())
        return [key, { value: field.value, ai: field.ai }]
      if (!isFilled(field.value) || field.ai)
        return [key, { value: proposed, ai: true }]
      return [key, { value: field.value, suggestion: proposed }]
    }),
  )
}

/** Takes back everything AI put in; what the user typed since then stays. */
export function undoAIFill(fields: FillFields, before: FillFields): FillFields {
  return Object.fromEntries(
    Object.entries(fields).map(([key, field]): [string, FillField] => {
      const previous = before[key]
      const untouched = field.ai || field.value === previous.value
      return [key, untouched ? previous : { value: field.value }]
    }),
  )
}

export interface FillOutcome {
  /** Fields that hold a value AI put there in this round. */
  filled: number
  /** Suggestions that still wait beside a different value. */
  differ: number
}

export function fillOutcome(
  fields: FillFields,
  before: FillFields,
): FillOutcome {
  const entries = Object.entries(fields)
  return {
    filled: entries.filter(
      ([key, field]) => field.ai && field.value !== before[key].value,
    ).length,
    differ: entries.filter(([, field]) => field.suggestion !== undefined)
      .length,
  }
}
