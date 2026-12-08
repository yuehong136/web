import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { APIError } from '@/api/client-types'
import { webLoginAPI } from '@/api/web-login'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'

export const webLoginKeys = {
  all: ['web-login'] as const,
  options: () => [...webLoginKeys.all, 'options'] as const,
  identities: () => [...webLoginKeys.all, 'identities'] as const,
  unlink: () => [...webLoginKeys.all, 'unlink'] as const,
}

/** The sign-in methods the page offers; anonymous and cheap, so cached briefly. */
export const useLoginOptions = () =>
  useQuery({
    queryKey: webLoginKeys.options(),
    queryFn: webLoginAPI.getOptions,
    staleTime: 60_000,
    retry: 1,
  })

export const useLoginIdentities = () =>
  useQuery({
    queryKey: webLoginKeys.identities(),
    queryFn: webLoginAPI.getIdentities,
  })

const unlinkRefusal = (error: unknown) =>
  error instanceof APIError
    ? (error.details as { outcome?: unknown } | undefined)?.outcome
    : undefined

/** The backend refuses to remove an account's last sign-in method. */
export const isLastSignInMethod = (error: unknown) =>
  unlinkRefusal(error) === 'last_sign_in_method'

/** An enterprise connection keeps this sign-in method; the next sign-in would bring it back. */
export const isManagedByOrganisation = (error: unknown) =>
  unlinkRefusal(error) === 'managed_by_organisation'

export const useUnlinkIdentity = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: webLoginKeys.unlink(),
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: (id: string) => webLoginAPI.unlinkIdentity(id),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: webLoginKeys.identities() }),
  })
}
