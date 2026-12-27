import { useQuery } from '@tanstack/react-query'
import { compilationKeys } from '@/hooks/compilation-query-keys'
import { useSharedModelOwner } from '@/hooks/model-owner'
import { pipelineGroups } from '../constant/compiler'

export function useCompilerGroups(enabled = true) {
  const shared = useSharedModelOwner()
  const groups = useQuery({
    queryKey: compilationKeys.groups(),
    // Most canvases have no compiler. Only fetch its catalogue code for an enabled query.
    queryFn: async () => {
      const { compilationAPI } = await import('@/api/knowledge-compilation')
      return compilationAPI.groups()
    },
    enabled: enabled && !shared,
    retry: false,
  })
  // A disabled observer can still see cached names from the reader's account.
  const options = shared ? [] : pipelineGroups(groups.data?.groups ?? [])
  return { shared, groups, options }
}
