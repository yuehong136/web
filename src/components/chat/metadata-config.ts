import type { SearchConfig } from '@/types/search'
import type { MetadataCondition } from '@/types/api'
import type {
  MetadataFilterMode,
  MetadataSemiAutoField,
} from '@/components/chat/MetadataFilter'
export const getMetadataMode = (
  metaDataFilter?: ChatFilter,
): MetadataFilterMode => {
  if (
    metaDataFilter?.method === 'auto' ||
    metaDataFilter?.method === 'semi_auto' ||
    metaDataFilter?.method === 'manual'
  ) {
    return metaDataFilter.method
  }
  if (!metaDataFilter?.method && metaDataFilter?.manual?.length) return 'manual'
  return 'disabled'
}

export const toMetadataCondition = (
  metaDataFilter?: ChatFilter,
): MetadataCondition => {
  return {
    logic: metaDataFilter?.logic || 'and',
    conditions: (metaDataFilter?.manual || []).map((item) => ({
      name: item.key || item.name || '',
      comparison_operator: item.op || item.comparison_operator || 'is',
      value: item.value ?? '',
    })),
  }
}

export const toMetadataSemiAutoFields = (
  metaDataFilter?: ChatFilter,
): MetadataSemiAutoField[] => {
  return (metaDataFilter?.semi_auto || [])
    .map((item) => {
      if (typeof item === 'string') return { key: item }
      return { key: item.key, op: item.op }
    })
    .filter((item) => Boolean(item.key))
}

export type ChatFilter = Omit<
  NonNullable<SearchConfig['meta_data_filter']>,
  'manual'
> & {
  manual?: Array<{
    key: string
    op: string
    value?: string | number | boolean
    name?: string
    comparison_operator?: string
  }>
}
