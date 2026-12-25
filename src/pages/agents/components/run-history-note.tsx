import { useTranslation } from 'react-i18next'
import { useRunList, useRunTarget } from '@/hooks/use-run-target'

/**
 * What else goes out of sight with an agent that has reliable runs. A site or
 * an agent without them gets no such text.
 */
export default function RunHistoryNote({ agentId }: { agentId: string }) {
  const { t } = useTranslation()
  const target = useRunTarget(agentId)
  const joined = Boolean(target.data && target.data.reason !== 'not_enabled')
  const list = useRunList(agentId, target.isSuccess)
  if (!joined && !list.data?.pages[0]?.runs.length) return null
  return <p className="text-sm text-fg-muted">{t('agents.deleteRunHistory')}</p>
}
