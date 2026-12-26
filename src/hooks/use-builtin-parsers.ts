import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { knowledgeAPI } from '@/api/knowledge'
import { useFetchTenantInfo } from '@/hooks/use-team-request'
import { selectBuiltinParsers } from '@/types/document-parser'

export function useBuiltinParsers(enabled = true, source?: readonly string[]) {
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
  const options = selectBuiltinParsers(
    failed || loading ? [] : (catalog.data ?? []),
    typeof ids === 'string' ? ids : '',
    source,
  ).map(({ value, name, title, disabled }) => ({
    value,
    label:
      name || t(`knowledge.settings.methods.${value}`, { defaultValue: title }),
    disabled,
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
