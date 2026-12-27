import { useSetAgent } from '@/hooks/use-agent-request'
import { toast } from '@/lib/toast'
import i18n from '@/locales/i18n'
import type { AgentFlow } from '@/types/agent'

export function useRenameAgent() {
  const setAgent = useSetAgent({ showToast: false })

  return {
    isLoading: setAgent.isLoading,
    rename: async (flow: AgentFlow, nextTitle: string) => {
      const title = nextTitle.trim()
      if (!title) return
      // Only the name: a listed agent comes without its canvas, and whatever
      // is sent in its place would be saved over the real one.
      await setAgent.setAgent({ id: flow.id, title })
      toast.success(i18n.t('agents.renameSuccess'))
    },
  }
}
