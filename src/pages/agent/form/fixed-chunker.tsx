import lowerFirst from 'lodash/lowerFirst.js'
import { useTranslation } from 'react-i18next'
import type { INextOperatorForm } from '../types'
import { fixedChunkerForm } from '../constant/fixed-chunkers'
import { Output, buildOutputList } from './components'

export function FixedChunkerForm({ node }: INextOperatorForm) {
  const { t } = useTranslation()
  return (
    <div className="space-y-space-base p-space-base">
      <p className="text-sm text-fg-muted">
        {t(`flow.${lowerFirst(node?.data.label)}Description`)}
      </p>
      <Output list={buildOutputList(fixedChunkerForm.outputs)} />
    </div>
  )
}
