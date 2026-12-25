import type {
  FormField,
  SubmitInteraction,
  Waiting,
} from '@/lib/runs/contract.generated'

/** What is typed. A number stays text until it is sent. */
export type FormValues = Record<string, Record<string, string | boolean>>
export type FormProblem = 'required' | 'number'

export const fieldId = (component: string, field: string) =>
  `${component}/${field}`

export const emptyValues = (forms: Waiting['forms']): FormValues =>
  Object.fromEntries(
    Object.entries(forms).map(([component, fields]) => [
      component,
      Object.fromEntries(
        Object.entries(fields).map(([name, field]) => [
          name,
          field.type === 'boolean' ? false : '',
        ]),
      ),
    ]),
  )

function read(
  field: FormField,
  value: string | boolean,
): { value?: string | number | boolean; problem?: FormProblem } {
  if (typeof value === 'boolean') return { value }
  if (!value.trim()) return field.optional ? {} : { problem: 'required' }
  if (field.type !== 'number') return { value }
  const number = Number(value)
  return Number.isFinite(number) ? { value: number } : { problem: 'number' }
}

/** The answer in the shape that the server compares with its form. */
export function readForm(
  forms: Waiting['forms'],
  values: FormValues,
): {
  response: SubmitInteraction['response']
  problems: Record<string, FormProblem>
} {
  const response: SubmitInteraction['response'] = {}
  const problems: Record<string, FormProblem> = {}
  for (const [component, fields] of Object.entries(forms)) {
    response[component] = {}
    for (const [name, field] of Object.entries(fields)) {
      const { value, problem } = read(field, values[component][name])
      if (problem) problems[fieldId(component, name)] = problem
      else if (value !== undefined) response[component][name] = value
    }
  }
  return { response, problems }
}
