import { useTranslation } from 'react-i18next'
import { Braces } from 'lucide-react'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import type { VariableOptionGroup } from '@/components/prompt-editor/types'
import type { PickerControlProps } from '@/components/ui/multi-value-trigger'
import { useExpandedVariableOptions } from '../../hooks/use-build-structured-output'

interface VariableSelectProps extends PickerControlProps {
  options: VariableOptionGroup[]
  value?: string
  onChange?: (value: string) => void
  placeholder?: string
  types?: string[]
  triggerClassName?: string
}

export function VariableSelect({
  options,
  types,
  value,
  ...control
}: VariableSelectProps) {
  const { t } = useTranslation()
  const groups = useExpandedVariableOptions(options, types)
  const available = groups.map((group) => ({
    label: group.label,
    options: group.options.map((item) => ({
      value: item.value,
      keywords: [
        group.title,
        item.parentLabel ?? '',
        item.label,
        item.type ?? '',
      ],
      icon: item.icon ?? <Braces aria-hidden />,
      label: (
        <span className="flex min-w-0 items-center gap-space-xs">
          <span className="max-w-1/3 truncate text-fg-muted">
            {item.parentLabel || group.title}
          </span>
          <span aria-hidden className="text-fg-subtle">
            /
          </span>
          <span
            className="min-w-0 flex-1 truncate text-left"
            title={item.label}
            dir="ltr"
          >
            {item.label}
          </span>
          {item.type && (
            <span className="shrink-0 font-mono text-xs text-fg-muted">
              {item.type}
            </span>
          )}
        </span>
      ),
    })),
  }))
  return (
    <SelectWithSearch
      {...control}
      allowClear
      value={value}
      options={available}
      emptyText={t('flow.variablePickerEmptyTitle')}
      fallbackLabel={value}
    />
  )
}
