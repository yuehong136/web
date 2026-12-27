import { useId } from 'react'
import { TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { GraphIssueList } from '../components/graph-issue-list'
import type { GraphIssue } from '../validation/graph-checks'

/** More rows would push the publish button out of the dialog. */
const SHORT_LIST = 3

/** What the checks found in the draft that is about to be published. */
export function GraphIssues({
  issues,
  onOpen,
}: {
  issues: GraphIssue[]
  onOpen?: () => void
}) {
  const { t } = useTranslation()
  const title = useId()
  return (
    <section
      aria-labelledby={title}
      className="rounded-radius-lg border border-line bg-surface"
    >
      <div className="flex gap-space-sm border-b border-line p-space-base">
        <TriangleAlert
          aria-hidden
          className="mt-0.5 size-icon-sm shrink-0 text-warning-fg"
        />
        <div className="space-y-space-2xs">
          <h4 id={title} className="text-sm font-medium">
            {t('agent.delivery.checks.title')}
          </h4>
          <p className="text-xs leading-relaxed text-fg-muted">
            {t('agent.delivery.checks.hint')}
          </p>
        </div>
      </div>
      <GraphIssueList issues={issues} short={SHORT_LIST} onOpen={onOpen} />
    </section>
  )
}
