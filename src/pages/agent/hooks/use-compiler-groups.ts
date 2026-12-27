import { useQuery } from '@tanstack/react-query'
import { compilationAPI } from '@/api/knowledge-compilation'
import { compilationKeys } from '@/hooks/use-knowledge-compilation'
import { useSharedModelOwner } from '@/hooks/model-owner'
import { pipelineGroups } from '../constant/compiler'

export function useCompilerGroups(enabled = true) {
  const shared = useSharedModelOwner()
  const groups = useQuery({
    queryKey: compilationKeys.groups(),
    queryFn: compilationAPI.groups,
    enabled: enabled && !shared,
    retry: false,
  })
  // A disabled observer can still see cached names from the reader's account.
  const options = shared ? [] : pipelineGroups(groups.data?.groups ?? [])
  return { shared, groups, options }
}
