import { MetadataFilter } from './MetadataFilter'
import { useMetadataKeys } from './reference-metadata-settings'
import {
  getMetadataMode,
  toMetadataCondition,
  toMetadataSemiAutoFields,
  type ChatFilter,
} from './metadata-config'

export function ChatMetadataFilter({
  datasetIds,
  value,
  onChange,
  fields = [],
}: {
  datasetIds: string[]
  fields?: string[]
  value?: ChatFilter
  onChange: (next: ChatFilter) => void
}) {
  const { data = [] } = useMetadataKeys(datasetIds)
  const selected = toMetadataSemiAutoFields(value)
  const conditions = toMetadataCondition(value)
  const names = new Set([
    ...fields,
    ...data,
    ...selected.map((item) => item.key),
    ...(conditions.conditions ?? []).map((item) => item.name),
  ])
  return (
    <MetadataFilter
      enabledModes={['disabled', 'manual', 'auto', 'semi_auto']}
      metadataFields={[...names].filter(Boolean)}
      mode={getMetadataMode(value)}
      onModeChange={(method) => onChange({ ...value, method })}
      value={conditions}
      onChange={(next) =>
        onChange({
          ...value,
          method: 'manual',
          logic: next.logic,
          manual: (next.conditions ?? []).map((item) => ({
            key: item.name,
            op: item.comparison_operator,
            value: item.value,
          })),
        })
      }
      semiAutoFields={selected}
      onSemiAutoFieldsChange={(items) =>
        onChange({
          ...value,
          method: 'semi_auto',
          semi_auto: items.map((item) => (item.op ? item : item.key)),
        })
      }
    />
  )
}
