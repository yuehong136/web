import { expect, it } from 'vitest'
import i18n from '@/locales/i18n'
import {
  Operations,
  VariableAssignerLogicalArrayOperator,
  VariableAssignerLogicalNumberOperator,
  VariableAssignerLogicalOperator,
} from '../../constant'
import { getVariableAssignerOperatorLabel } from '../../form/variable-assigner/utils'
import { copyKey } from '../copy-key'

it('finds the copy of every option', () => {
  for (const option of Object.values(Operations))
    expect(i18n.exists(`flow.operationsOptions.${copyKey(option)}`)).toBe(true)

  // An operator without a copy would be shown as it is stored.
  const operators = [
    VariableAssignerLogicalOperator,
    VariableAssignerLogicalNumberOperator,
    VariableAssignerLogicalArrayOperator,
  ].flatMap((group) => Object.values(group) as string[])
  const label = (operator: string) =>
    getVariableAssignerOperatorLabel(i18n.t, operator)
  for (const operator of operators) expect(label(operator)).not.toBe(operator)
})
