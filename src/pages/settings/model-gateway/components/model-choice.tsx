import { useTranslation } from 'react-i18next'
import type { GatewayCatalogModel } from '@/api/model-gateway'
import {
  SelectWithSearch,
  type SelectOptionGroup,
} from '@/components/ui/select-with-search'
import { PREFIX } from '../utils'

interface ModelChoiceProps {
  /** The models on offer, each under its call name. */
  models: GatewayCatalogModel[]
  /** A call name, or '' for none. */
  value: string
  onChange: (value: string) => void
  ariaLabel: string
  placeholder?: string
  allowClear?: boolean
  disabled?: boolean
  /** How a model is written into the value; its call name by default. */
  nameOf?: (model: GatewayCatalogModel) => string
  className?: string
}

/** One model of the catalog by call name, searchable and grouped by provider. */
export function ModelChoice({
  models,
  value,
  onChange,
  ariaLabel,
  placeholder,
  allowClear = false,
  disabled = false,
  nameOf = (model) => model.call_name,
  className,
}: ModelChoiceProps) {
  const { t } = useTranslation()
  const groups = new Map<string, SelectOptionGroup>()
  const names = new Set<string>()
  for (const model of models) {
    const name = nameOf(model)
    if (names.has(name)) continue
    names.add(name)
    const group = groups.get(model.provider) ?? {
      label: model.provider,
      options: [],
    }
    group.options?.push({
      value: name,
      label: name,
      keywords: [model.model_name, model.provider, model.instance_name],
    })
    groups.set(model.provider, group)
  }
  const options = [...groups.values()]
  // A saved name that is no longer on offer stays visible instead of vanishing.
  if (value && !names.has(value)) options.unshift({ value, label: value })
  return (
    <SelectWithSearch
      options={options}
      value={value}
      onChange={onChange}
      ariaLabel={ariaLabel}
      allowClear={allowClear}
      disabled={disabled}
      placeholder={placeholder ?? t(`${PREFIX}.modelChoice.placeholder`)}
      emptyText={t(`${PREFIX}.modelChoice.empty`)}
      searchPlaceholder={t(`${PREFIX}.modelChoice.search`)}
      triggerClassName={className}
    />
  )
}
