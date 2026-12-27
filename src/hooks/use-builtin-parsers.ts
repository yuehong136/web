import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { knowledgeAPI } from '@/api/knowledge'
import { useFetchTenantInfo } from '@/hooks/use-team-request'
import { selectBuiltinParsers } from '@/types/document-parser'

export function useBuiltinParsers(enabled = true, source?: readonly string[]) {
  const { t } = useTranslation()
  const tenant = useFetchTenantInfo()
  // Public per-server capability, shared by all parser controls. A failed
  // probe uses the existing Python order without bypassing catalog checks.
  const runtime = useQuery({
    queryKey: ['backend-language'],
    queryFn: knowledgeAPI.knowledgeBase.backendLanguage,
    // A canvas-only editor still needs the backend's write contract.
    staleTime: Infinity,
    retry: false,
  })
  const catalog = useQuery({
    queryKey: ['builtin-parsers', tenant.tenantInfo?.tenant_id],
    enabled: enabled && !!tenant.tenantInfo,
    queryFn: ({ signal }) => knowledgeAPI.knowledgeBase.builtinParsers(signal),
    retry: false,
    staleTime: 60_000,
  })
  const ids = tenant.tenantInfo?.parser_ids
  const failed =
    catalog.isError ||
    tenant.isError ||
    (!tenant.isLoading && typeof ids !== 'string')
  const loading =
    !failed &&
    (runtime.isPending ||
      catalog.isPending ||
      tenant.isLoading ||
      !tenant.tenantInfo)
  const options = selectBuiltinParsers(
    failed || loading ? [] : (catalog.data ?? []),
    typeof ids === 'string' ? ids : '',
    source,
    runtime.data,
  ).map(({ value, name, title, disabled }) => ({
    value,
    label:
      name ||
      t(`knowledge.documents.parserNames.${value}`, { defaultValue: title }),
    disabled,
  }))
  return {
    tenantId: tenant.tenantInfo?.tenant_id,
    ...(runtime.isSuccess ? { runtime: runtime.data } : {}),
    runtimeReady: !runtime.isPending,
    loading,
    failed,
    options,
    available: (id: string) =>
      options.some((row) => row.value === id && !row.disabled),
    retry: () => {
      if (tenant.isError || !options.length) void tenant.refetch()
      if (runtime.isError) void runtime.refetch()
      if (tenant.tenantInfo && (catalog.isError || !options.length))
        void catalog.refetch()
    },
  }
}
