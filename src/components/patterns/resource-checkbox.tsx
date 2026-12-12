import { useTranslation } from 'react-i18next'
import { Checkbox } from '@/components/ui/checkbox'
import type { ResourceSelection } from './resource-parts'

export function ResourceCheckbox({
  name,
  selection,
}: {
  name: string
  selection: ResourceSelection
}) {
  const { t } = useTranslation()
  return (
    <Checkbox
      checked={selection.checked}
      disabled={selection.disabled}
      onCheckedChange={(value) => selection.onCheckedChange(value === true)}
      aria-label={selection.label ?? t('common.patterns.select', { name })}
    />
  )
}
