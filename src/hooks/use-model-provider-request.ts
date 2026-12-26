import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { apiClient } from '@/api/client'
import { modelProvidersAPI } from '@/api/llm-providers'
import { modelGatewayKeys } from '@/hooks/use-model-gateway-request'
import type { ModelInstance } from '@/api/llm-provider-types'
import { llmKeys } from '@/hooks/use-llm-request'
import { teamKeys } from '@/hooks/use-team-request'
import { skillKeys, skillCoreKeys } from '@/hooks/skill-query-keys'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'

export const modelProviderKeys = {
  all: ['model-providers'] as const,
  connectionCatalog: (instance: ModelInstance, remote: boolean) =>
    [
      ...modelProviderKeys.all,
      'connection-catalog',
      instance.provider_name,
      instance.id,
      instance.region,
      instance.status,
      remote,
    ] as const,
  catalog: (provider: string, region: string, name?: string) =>
    [...modelProviderKeys.all, 'catalog', provider, region, name] as const,
  providers: () => [...modelProviderKeys.all, 'configured'] as const,
  instances: (provider: string) =>
    [...modelProviderKeys.all, 'instances', provider] as const,
  instanceBalance: (provider: string, instance: string) =>
    [...modelProviderKeys.instances(provider), instance, 'balance'] as const,
  instanceTasks: (provider: string, instance: string) =>
    [...modelProviderKeys.instances(provider), instance, 'tasks'] as const,
  models: () => [...modelProviderKeys.all, 'models'] as const,
  defaults: () => [...modelProviderKeys.all, 'defaults'] as const,
}
// Shared with the route loaders that start these requests ahead of the page.
export const modelProvidersQueryOptions = () =>
  queryOptions({
    queryKey: modelProviderKeys.providers(),
    queryFn: ({ signal }) => modelProvidersAPI.providers(false, signal),
  })
export const tenantModelsQueryOptions = () =>
  queryOptions({
    queryKey: modelProviderKeys.models(),
    queryFn: ({ signal }) => modelProvidersAPI.models(signal),
  })
export const modelDefaultsQueryOptions = () =>
  queryOptions({
    queryKey: modelProviderKeys.defaults(),
    queryFn: ({ signal }) => modelProvidersAPI.defaults(signal),
  })
export const useCatalogModels = (
  provider: string,
  region: string,
  enabled = true,
) =>
  useQuery({
    queryKey: modelProviderKeys.catalog(provider, region),
    queryFn: ({ signal }) =>
      modelProvidersAPI.catalog(provider, region, signal),
    retry: false,
    staleTime: 5 * 60 * 1000,
    enabled,
  })

// Live discovery may contact a paid provider. Only an explicit refetch may run it.
export const useInstanceCatalog = (instance: ModelInstance, remote = false) =>
  useQuery({
    queryKey: modelProviderKeys.connectionCatalog(instance, remote),
    queryFn: ({ signal }) =>
      modelProvidersAPI.instanceCatalog(
        instance.provider_name,
        instance.id,
        remote,
        signal,
      ),
    enabled: !remote,
    retry: false,
    gcTime: 0,
    staleTime: remote ? 'static' : 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })

export const useCatalogDetail = (
  provider: string,
  region: string,
  name: string,
) =>
  useQuery({
    queryKey: modelProviderKeys.catalog(provider, region, name),
    queryFn: ({ signal }) =>
      modelProvidersAPI.catalogDetail(provider, region, name, signal),
    retry: false,
  })

export const useModelProviders = () => useQuery(modelProvidersQueryOptions())
export const useProviderInstances = (provider: string) =>
  useQuery({
    queryKey: modelProviderKeys.instances(provider),
    queryFn: ({ signal }) => modelProvidersAPI.instances(provider, signal),
    enabled: !!provider,
  })
export const useProviderInstanceBalance = (
  provider: string,
  instance: string,
) =>
  useQuery({
    queryKey: modelProviderKeys.instanceBalance(provider, instance),
    queryFn: ({ signal }) =>
      modelProvidersAPI.instanceBalance(provider, instance, signal),
    retry: false,
    gcTime: 0,
    // Only the disclosure and its manual refresh should contact the provider.
    staleTime: 'static',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
export const useProviderInstanceTasks = (provider: string, instance: string) =>
  useQuery({
    queryKey: modelProviderKeys.instanceTasks(provider, instance),
    queryFn: ({ signal }) =>
      modelProvidersAPI.instanceTasks(provider, instance, signal),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
export const useProviderInstanceTask = (
  provider: string,
  instance: string,
  task: string,
) =>
  useQuery({
    queryKey: [...modelProviderKeys.instanceTasks(provider, instance), task],
    queryFn: ({ signal }) =>
      modelProvidersAPI.instanceTask(provider, instance, task, signal),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
export const useTenantModels = () => useQuery(tenantModelsQueryOptions())
export const useModelDefaults = () => useQuery(modelDefaultsQueryOptions())

/** Guard every continuation, including invalidation, against a changed account. */
export function useModelProviderMutation<T = unknown>() {
  const client = useQueryClient()
  return useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (operation: (isCurrent: () => boolean) => Promise<T>) => {
      const isCurrent = apiClient.captureOwner()
      try {
        const result = await operation(isCurrent)
        if (!isCurrent())
          throw new DOMException('Request superseded', 'AbortError')
        return result
      } finally {
        if (isCurrent())
          await Promise.all(
            [
              modelProviderKeys.all,
              modelGatewayKeys.catalog(),
              modelGatewayKeys.overviews(),
              llmKeys.all,
              teamKeys.tenantInfo(),
              skillKeys.models(),
              skillCoreKeys.models(),
            ].map((queryKey) => client.invalidateQueries({ queryKey })),
          )
      }
    },
  })
}

export function useDefaultModelReference(
  type: import('@/api/llm-provider-types').ModelType,
) {
  const query = useModelDefaults()
  return {
    reference:
      query.data?.find((model) => model.model_type === type && model.enable)
        ?.model_id ?? '',
    isPending: query.isPending,
    isError: query.isError,
  }
}
