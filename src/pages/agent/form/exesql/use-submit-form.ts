import { agentAPI } from '@/api/agent'
import { toast } from '@/lib/toast'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { databaseConnectionPayload, type ExeSqlFormValues } from './connection'

export function useSubmitForm() {
  const { t } = useTranslation()
  const mutation = useMutation({
    mutationFn: async (values: ExeSqlFormValues) =>
      agentAPI.testDbConnect(databaseConnectionPayload(values)),
    onSuccess: () => {
      toast.success(t('flow.databaseConnectionTestSucceeded'))
    },
    onError: () => {
      toast.error(t('flow.databaseConnectionTestFailed'))
    },
  })

  return {
    testConnection: mutation.mutateAsync,
    isLoading: mutation.isPending,
  }
}
