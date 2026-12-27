import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { KeyRound } from 'lucide-react'
import { systemAPI } from '@/api/system'
import { Button } from '@/components/ui/button'
import { agentQueryKeys } from '@/hooks/agent-query-keys'
import { apiTokenKeys } from '@/hooks/use-api-token-request'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'

/** The one thing between an owner without any access token and a link. */
export function CreateAccessToken() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const create = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async () => {
      await systemAPI.createToken({
        name: t('agent.shareEmbed.tokenName'),
        description: t('agent.shareEmbed.tokenDescription'),
      })
      void queryClient.invalidateQueries({ queryKey: apiTokenKeys.list() })
      // Until the token is read back there is no link to go on with.
      await queryClient.refetchQueries(
        { queryKey: agentQueryKeys.deliveryToken() },
        { throwOnError: true },
      )
    },
  })
  return (
    <div className="space-y-space-sm">
      <Button loading={create.isPending} onClick={() => create.mutate()}>
        {!create.isPending && <KeyRound aria-hidden />}
        {t('agent.shareEmbed.createToken')}
      </Button>
      {create.isError && (
        <p role="alert" className="text-sm text-danger-fg">
          {t('agent.shareEmbed.createTokenFailed')}
        </p>
      )}
    </div>
  )
}
