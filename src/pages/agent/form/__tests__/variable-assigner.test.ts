import { expect, it } from 'vitest'
import {
  variableAssignerSchema,
  needsParameter,
} from '../variable-assigner/schema'

function assign(operator: string, parameter?: unknown) {
  const row =
    parameter === undefined
      ? { variable: 'begin@items', operator }
      : { variable: 'begin@items', operator, parameter }
  return variableAssignerSchema.safeParse({ variables: [row] })
}
it.each(['clear', 'remove_first', 'remove_last'])(
  'accepts absent and null parameters for %s',
  (operator) => {
    expect(needsParameter(operator)).toBe(false)
    expect(assign(operator).success).toBe(true)
    expect(assign(operator, null).success).toBe(true)
  },
)
it('retains falsy assignment values and rejects missing required parameters', () => {
  for (const parameter of [false, 0, '', {}, []]) {
    expect(assign('set', parameter).data?.variables?.[0]?.parameter).toEqual(
      parameter,
    )
  }
  for (const operator of ['set', 'overwrite', '+=', 'append', 'extend']) {
    expect(needsParameter(operator)).toBe(true)
    expect(assign(operator).success).toBe(false)
    expect(assign(operator, null).success).toBe(false)
  }
})
