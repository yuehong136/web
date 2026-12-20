import { useQuery } from '@tanstack/react-query'
import { fetchImageUsage, type ImageUsageFilter } from '@/api/image-usage'
import { useAuthStore } from '@/stores/auth'

export const imageUsageKeys = {
  summary: (
    tenant: string | undefined,
    user: string | undefined,
    filter: ImageUsageFilter,
  ) => ['platform-image-usage', tenant, user, filter] as const,
}

export function useImageUsage(filter: ImageUsageFilter) {
  const tenant = useAuthStore((state) => state.tenant?.id)
  const user = useAuthStore((state) => state.user?.id)
  return useQuery({
    queryKey: imageUsageKeys.summary(tenant, user, filter),
    queryFn: ({ signal }) => fetchImageUsage(filter, signal),
    retry: false,
    gcTime: 0,
  })
}
