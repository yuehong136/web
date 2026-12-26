import type { useTranslation } from 'react-i18next'
import { VariableAssignerLogicalNumberOperatorLabelMap } from '../../constant'
import { copyKey } from '../../utils/copy-key'

export function getVariableAssignerOperatorLabel(
  t: ReturnType<typeof useTranslation>['t'],
  operator?: string,
) {
  if (!operator) {
    return ''
  }

  const labelKey = copyKey(
    VariableAssignerLogicalNumberOperatorLabelMap[
      operator as keyof typeof VariableAssignerLogicalNumberOperatorLabelMap
    ] || operator,
  )

  return t(`flow.variableAssignerLogicalOperatorOptions.${labelKey}`, operator)
}
