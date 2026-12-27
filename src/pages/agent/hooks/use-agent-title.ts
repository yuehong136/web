import { useTranslation } from 'react-i18next'
import { resolveLocalizedText } from '@/lib/agent'
import type { AgentFlow } from '@/types/agent'
import { renameDraft, useAgentDraft } from '../draft'

/** The agent's name: as typed, else as last saved, else as it was read. */
export function useAgentTitle(flow?: AgentFlow) {
  const { t } = useTranslation()
  const typed = useAgentDraft((state) => state.title)
  const justSaved = useAgentDraft((state) => state.savedTitle)
  const savedTitle =
    justSaved ??
    (flow?.title
      ? resolveLocalizedText(flow.title, t('agent.unnamedAsset'))
      : '')
  return {
    title: typed ?? savedTitle,
    savedTitle,
    setTitle: (next: string) => renameDraft(next, savedTitle),
  }
}
