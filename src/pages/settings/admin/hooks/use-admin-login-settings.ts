import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  adminAPI,
  type AdminFeishuLoginUpdate,
  type RegistrationRequestState,
} from '@/api/admin'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { adminKeys } from './use-admin-users'

export const adminLoginKeys = {
  all: [...adminKeys.all, 'login'] as const,
  feishu: () => [...adminLoginKeys.all, 'feishu'] as const,
  requests: () => [...adminLoginKeys.all, 'requests'] as const,
  requestPage: (state: RegistrationRequestState, page: number) =>
    [...adminLoginKeys.requests(), state, page] as const,
}

export const useAdminFeishuLogin = () =>
  useQuery({
    queryKey: adminLoginKeys.feishu(),
    queryFn: () => adminAPI.getFeishuLogin(),
    retry: false,
  })

export const useUpdateAdminFeishuLogin = () => {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: (update: AdminFeishuLoginUpdate) =>
      adminAPI.updateFeishuLogin(update),
    onSuccess: (saved) => queryClient.setQueryData(adminLoginKeys.feishu(), saved),
  })
}

export const REGISTRATION_PAGE_SIZE = 20

export const useRegistrationRequests = (
  state: RegistrationRequestState,
  page: number,
) =>
  useQuery({
    queryKey: adminLoginKeys.requestPage(state, page),
    queryFn: () =>
      adminAPI.listRegistrationRequests({
        state,
        page,
        pageSize: REGISTRATION_PAGE_SIZE,
      }),
    retry: false,
  })

export type RegistrationDecision = 'approve' | 'reject'

export const useReviewRegistrationRequest = () => {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: ({ id, decision }: { id: string; decision: RegistrationDecision }) =>
      decision === 'approve'
        ? adminAPI.approveRegistrationRequest(id)
        : adminAPI.rejectRegistrationRequest(id),
    // Whatever happened (decided here or elsewhere), the queue changed.
    onSettled: (_result, _error, { decision }) => {
      void queryClient.invalidateQueries({ queryKey: adminLoginKeys.requests() })
      if (decision === 'approve')
        void queryClient.invalidateQueries({ queryKey: adminKeys.users() })
    },
  })
}
