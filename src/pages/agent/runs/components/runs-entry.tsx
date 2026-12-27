import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useRunTarget } from '@/hooks/use-run-target'
import { runPath } from '../run-path'

/** The way to reliable runs, shown only where one can be started. Its bar is
 * the container that decides whether there is room for the words. */
export default function RunsEntry({ agentId }: { agentId: string }) {
  const { t } = useTranslation()
  const { data } = useRunTarget(agentId)
  if (!data?.available) return null
  return (
    <Button asChild variant="ghost" size="sm">
      <Link to={runPath(agentId)} aria-label={t('agent.explore.reliableRuns')}>
        <ShieldCheck className="size-icon-sm" />
        <span className="hidden @5xl:inline">
          {t('agent.explore.reliableRuns')}
        </span>
      </Link>
    </Button>
  )
}
