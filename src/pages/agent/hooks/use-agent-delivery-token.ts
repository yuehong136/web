import { useQuery } from '@tanstack/react-query'
import { systemAPI } from '@/api/system'
import { agentQueryKeys } from '@/hooks/use-agent-query'
import type { SystemAPIToken } from '@/types/api'

/** Links carry the public half of the owner's first access token. */
const pickToken = (tokens?: SystemAPIToken[]) => tokens?.[0]

export function useAgentDeliveryToken(enabled = true) {
  const query = useQuery({
    queryKey: agentQueryKeys.deliveryToken(),
    queryFn: () => systemAPI.getTokenList(),
    enabled,
    staleTime: 60_000,
  })
  const { refetch } = query
  const picked = pickToken(query.data)

  return {
    token: picked?.beta || '',
    /** What the owner sees in the list of access tokens. */
    name: picked?.name || '',
    isPending: query.isPending,
    isFetching: query.isFetching,
    isError: query.isError,
    refetch,
    /** Empty when there is none, or when the list cannot be read. */
    readToken: async () =>
      (picked ?? pickToken((await refetch()).data))?.beta || '',
  }
}
