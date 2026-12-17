import { useQuery } from '@tanstack/react-query'
import { fetchImageUsage, type ImageUsageFilter } from '@/api/image-usage'
import { useAuthStore } from '@/stores/auth'

export const imageUsageKeys = {
  summary: (user: string | undefined, filter: ImageUsageFilter) =>
    ['platform-image-usage', user, filter] as const,
}

export function useImageUsage(filter: ImageUsageFilter) {
  const user = useAuthStore((state) => state.user?.id)
  return useQuery({
    queryKey: imageUsageKeys.summary(user, filter),
    queryFn: ({ signal }) => fetchImageUsage(filter, signal),
    retry: false,
    gcTime: 0,
  })
}
