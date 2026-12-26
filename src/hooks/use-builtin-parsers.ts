import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { knowledgeAPI } from '@/api/knowledge'
import { useFetchTenantInfo } from '@/hooks/use-team-request'
import {
  DOCUMENT_PARSER_TYPE_LABELS,
  type DocumentParserType,
  parserFormId,
} from '@/types/document-parser'

// Tenant preferences can narrow or rename the catalog, never grant an
// unavailable method. Older tenants use "naive" for the general template.
function preferences(config?: string) {
  const names = new Map<string, string>()
  for (const item of config?.split(',') ?? []) {
    const [id, ...title] = item.split(':')
    if (!id.trim()) continue
    const value = parserFormId(id.trim())
    const label = title.join(':').trim()
    names.set(
      value,
      label === DOCUMENT_PARSER_TYPE_LABELS[value as DocumentParserType]
        ? ''
        : label,
    )
  }
  return names
}

export function useBuiltinParsers(enabled = true, required?: string) {
  const { t } = useTranslation()
  const tenant = useFetchTenantInfo()
  const catalog = useQuery({
    queryKey: ['builtin-parsers'],
    enabled,
    queryFn: ({ signal }) => knowledgeAPI.knowledgeBase.builtinParsers(signal),
    retry: false,
    staleTime: 60_000,
  })
  const ids = tenant.tenantInfo?.parser_ids
  const failed =
    catalog.isError ||
    tenant.isError ||
    (!tenant.isLoading && typeof ids !== 'string')
  const loading = !failed && (catalog.isPending || !tenant.tenantInfo)
  const names = preferences(typeof ids === 'string' ? ids : undefined)
  const options = (failed || loading ? [] : (catalog.data ?? []))
    .filter(({ parser_id }) => !names.size || names.has(parser_id))
    .map(({ parser_id, title, enabled }) => ({
      value: parser_id,
      label:
        names.get(parser_id) ||
        t(`knowledge.settings.methods.${parser_id}`, { defaultValue: title }),
      disabled: !enabled || (!!required && required !== parser_id),
    }))
  return {
    loading,
    failed,
    options,
    available: (id: string) =>
      options.some((row) => row.value === id && !row.disabled),
    retry: () => {
      if (tenant.isError || !options.length) void tenant.refetch()
      if (catalog.isError || !options.length) void catalog.refetch()
    },
  }
}
