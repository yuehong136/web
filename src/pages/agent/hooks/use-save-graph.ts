import { useCallback, useState } from 'react'
import { useBuildDslData, type BuildDslDataOptions } from './use-build-dsl'
import { toast } from '@/lib/toast'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { useSetAgent } from '@/hooks/use-agent-mutation'
import i18n from '@/locales/i18n'
import { compilerCanSave } from '../constant/compiler'
import { saveDraft } from '../draft'

export const useSaveGraph = (agentId?: string, showMessage: boolean = true) => {
  const { buildDslData, nameInTurn } = useBuildDslData()
  // From the press on, also while another save or a read goes first.
  const [saves, setSaves] = useState(0)
  const { setAgent } = useSetAgent({
    showToast: showMessage,
    errorFeedback: showMessage
      ? MutationErrorFeedback.Local
      : MutationErrorFeedback.Silent,
  })

  const saveGraph = useCallback(
    async (
      title: string,
      options?: {
        release?: boolean
        autosave?: boolean
      } & BuildDslDataOptions,
    ) => {
      if (!agentId) {
        if (showMessage) {
          toast.error('Agent ID is required')
        }
        return null
      }

      const name = nameInTurn(agentId, title)
      setSaves((count) => count + 1)
      return saveDraft(
        agentId,
        () => {
          const dsl = buildDslData(options)
          if (!compilerCanSave(dsl, options?.release)) {
            const message = i18n.t('flow.compilerRequired')
            if (!options?.autosave) toast.error(message)
            throw new Error(message)
          }
          return { title: name(), dsl }
        },
        (built) =>
          setAgent({
            id: agentId,
            ...built,
            ...(options?.autosave ? { autosave: true } : {}),
            ...(options?.release !== undefined
              ? { release: options.release }
              : {}),
          }),
      ).finally(() => setSaves((count) => count - 1))
    },
    [agentId, buildDslData, nameInTurn, setAgent, showMessage],
  )

  return { saveGraph, buildDslData, loading: saves > 0 }
}
