import { BeginQueryType } from '../../constant'
import type { BeginQuery } from '../../types'
import {
  isRetiredWorkflowInputType,
  jsonInputText,
  parseJsonInput,
} from '../../utils/workflow-input-types'

/** As many options as there are number keys to pick them with, at a glance. */
export const CARD_LIMIT = 6

export interface Choice {
  value: unknown
  /** The text of an option. Yes and no are named by the form. */
  label?: string
}

export interface Question {
  input: BeginQuery
  kind:
    | 'line'
    | 'paragraph'
    | 'number'
    | 'json'
    | 'file'
    | 'cards'
    | 'list'
    | 'retired'
  choices: Choice[]
  /** What the field holds at first: the server's value, or nothing. */
  initial: unknown
}

export type Problem =
  'required' | 'notChosen' | 'notNumber' | 'notInteger' | 'json'

/** Stands for text in a number field that is no number: the browser hides it. */
export const NOT_A_NUMBER = 'NaN'

const numeric = new Set(['number', 'float', BeginQueryType.Integer])

/** Number fields keep their text and choices their position, so that "nothing
 * yet" is neither zero nor no. */
export function toQuestion(input: BeginQuery): Question {
  const { type, value, options } = input
  const ask = (
    kind: Question['kind'],
    initial: unknown,
    choices: Choice[] = [],
  ): Question => ({ input, kind, initial, choices })
  const pick = (choices: Choice[]) => {
    const index = choices.findIndex(
      (choice) => value != null && String(choice.value) === String(value),
    )
    return index < 0 ? undefined : index
  }

  if (isRetiredWorkflowInputType(type)) return ask('retired', undefined)
  if (numeric.has(type))
    return ask('number', Number.isFinite(value) ? String(value) : '')
  if (type === BeginQueryType.Boolean) {
    const choices = [{ value: true }, { value: false }]
    return ask('cards', pick(choices), choices)
  }
  if (type === BeginQueryType.Options && options?.length) {
    const choices = options.map((option) => ({
      value: option,
      label: String(option),
    }))
    return ask(
      choices.length > CARD_LIMIT ? 'list' : 'cards',
      pick(choices),
      choices,
    )
  }
  if (type === BeginQueryType.File)
    return ask('file', Array.isArray(value) ? value : [])
  if (type === BeginQueryType.Object)
    return ask('json', jsonInputText(value) || (input.optional ? '' : '{}'))
  const short = type === BeginQueryType.Line || type === BeginQueryType.Options
  return ask(
    short ? 'line' : 'paragraph',
    typeof value === 'string' ? value : '',
  )
}

/** The answer as the backend takes it, or what is still wrong with it. */
export function readAnswer(
  { input, kind, choices, initial }: Question,
  draft: unknown,
): { value: unknown } | { problem: Problem } {
  const missing = (value: unknown, problem: Problem = 'required') =>
    input.optional ? { value } : { problem }

  switch (kind) {
    case 'number': {
      if (draft === '') return missing(null)
      const value = Number(draft)
      if (!Number.isFinite(value)) return { problem: 'notNumber' }
      return input.type === BeginQueryType.Integer &&
        !Number.isInteger(value) &&
        draft !== initial
        ? { problem: 'notInteger' }
        : { value }
    }
    case 'cards':
    case 'list': {
      const choice = choices[draft as number]
      if (choice) return { value: choice.value }
      return missing(
        input.type === BeginQueryType.Boolean ? null : '',
        'notChosen',
      )
    }
    case 'file':
      return (draft as unknown[]).length ? { value: draft } : missing([])
    case 'json': {
      const value = parseJsonInput(draft, input.optional)
      return value === undefined ? { problem: 'json' } : { value }
    }
    default: {
      const value = String(draft ?? '').trim()
      return value ? { value } : missing('')
    }
  }
}
