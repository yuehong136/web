import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronRight, X } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { StatusDot } from '@/components/patterns/status-dot'
import { Button } from '@/components/ui/button'
import { formatRelativeTime, formatTimestampDetailed } from '@/lib/utils'
import type { AgentGlobalVariable } from '@/types/agent'
import { inspectNode } from '../../canvas/canvas-state'
import { useLastRun } from '../../canvas/last-run'
import { PipelineWorkbenchView } from '../../features/pipeline-workbench/types'
import {
  AgentRuntimeStatus,
  RuntimeWorkbenchView,
} from '../../features/runtime-workbench/types'
import { NodeMessageEventType } from '../../hooks/use-node-loading'
import {
  isPipelineSummary,
  type RunSummary,
} from '../../hooks/use-runtime-panel'
import { OperatorTile } from '../../operator-icon'
import useGraphStore from '../../store'
import type { GraphIssue } from '../../validation/graph-checks'
import { GraphIssueList } from '../graph-issue-list'
import { RUNTIME_STATUS_LABEL, RUNTIME_STATUS_TONE } from '../runtime-status'
import './panel.css'

const SHORT_LIST = 5

export interface EditorOverviewProps {
  id: string
  issues: GraphIssue[]
  /** Left out where runs are not offered. */
  run?: RunSummary
  /** Left out where they cannot be changed. */
  variables?: Record<string, AgentGlobalVariable>
  onOpenRuntime: (view: string) => void
  onOpenVariables: () => void
  onClose: () => void
}

/**
 * What is worth knowing about the open agent: problems that would show up in a
 * run, how the last run went, and the conversation variables. A part with
 * nothing to say is not there.
 */
export function EditorOverviewPanel({
  id,
  issues,
  run,
  variables = {},
  onOpenRuntime,
  onOpenVariables,
  onClose,
}: EditorOverviewProps) {
  const { t } = useTranslation()
  const named = Object.entries(variables)
  const ran = run && (run.lastRunAt || run.status !== AgentRuntimeStatus.IDLE)

  return (
    <div id={id} className="editor-overview scroll-area">
      <header className="editor-overview-header">
        <h2>{t('agent.overview.title')}</h2>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t('agent.overview.close')}
          title={t('agent.overview.close')}
          onClick={onClose}
        >
          <X aria-hidden />
        </Button>
      </header>

      {issues.length > 0 && (
        <Section title={t('agent.overview.problems')} count={issues.length}>
          <div className="editor-overview-rows">
            <GraphIssueList issues={issues} short={SHORT_LIST} />
          </div>
        </Section>
      )}

      {ran && (
        <Section title={t('agent.overview.lastRun')}>
          <LastRun run={run} onOpenRuntime={onOpenRuntime} />
        </Section>
      )}

      {named.length > 0 && (
        <Section
          title={t('agent.overview.variables')}
          count={named.length}
          action={
            <Button
              variant="ghost"
              size="sm"
              aria-haspopup="dialog"
              aria-label={t('agent.overview.editVariables')}
              onClick={onOpenVariables}
            >
              {t('common.edit')}
            </Button>
          }
        >
          <dl className="editor-overview-variables">
            {named.map(([key, { name, type, value }]) => (
              <div key={key}>
                <dt>
                  <span title={name || key}>{name || key}</span>
                  {type && <small>{type}</small>}
                </dt>
                <dd>{preview(value) || t('agent.overview.noValue')}</dd>
              </div>
            ))}
          </dl>
        </Section>
      )}

      {!issues.length && !ran && !named.length && (
        <p className="editor-overview-empty">{t('agent.overview.empty')}</p>
      )}
    </div>
  )
}

const preview = (value: unknown) =>
  typeof value === 'object' && value !== null
    ? JSON.stringify(value)
    : String(value ?? '')

function Section({
  title,
  count,
  action,
  children,
}: {
  title: string
  count?: number
  action?: ReactNode
  children: ReactNode
}) {
  const heading = useId()
  return (
    <section aria-labelledby={heading}>
      <div className="editor-overview-heading">
        <h3 id={heading}>
          {title}
          {count !== undefined && <span>{count}</span>}
        </h3>
        {action}
      </div>
      {children}
    </section>
  )
}

function LastRun({
  run,
  onOpenRuntime,
}: {
  run: RunSummary
  onOpenRuntime: (view: string) => void
}) {
  const { t } = useTranslation()
  const pipeline = isPipelineSummary(run)
  // By id: an event of the run renders this only when a step has failed.
  const failed = useLastRun(
    useShallow(({ events }) =>
      Object.keys(events).filter((node) =>
        events[node].some(
          ({ event, data }) =>
            event === NodeMessageEventType.NodeFinished && !!data.error,
        ),
      ),
    ),
  )
  return (
    <div className="editor-overview-run">
      <p>
        <StatusDot
          tone={RUNTIME_STATUS_TONE[run.status]}
          label={t(RUNTIME_STATUS_LABEL[run.status])}
        />
        {run.lastRunAt ? (
          <time
            dateTime={new Date(run.lastRunAt).toISOString()}
            title={formatTimestampDetailed(run.lastRunAt)}
          >
            {formatRelativeTime(run.lastRunAt)}
          </time>
        ) : null}
      </p>
      {run.lastError && (
        <p className="editor-overview-error">{run.lastError}</p>
      )}
      {failed.map((node) => (
        <FailedStep key={node} id={node} />
      ))}
      <div className="editor-overview-links">
        {run.hasLogs && (
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              onOpenRuntime(
                pipeline ? PipelineWorkbenchView.LOG : RuntimeWorkbenchView.LOG,
              )
            }
          >
            {t(pipeline ? 'agent.overview.steps' : 'agent.overview.logs')}
          </Button>
        )}
        {pipeline
          ? run.outputAvailable && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onOpenRuntime(PipelineWorkbenchView.OUTPUT)}
              >
                {t('agent.overview.result')}
              </Button>
            )
          : run.messageCount > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onOpenRuntime(RuntimeWorkbenchView.CONVERSATION)}
              >
                {t('agent.overview.conversation')}
              </Button>
            )}
      </div>
    </div>
  )
}

function FailedStep({ id }: { id: string }) {
  const { t } = useTranslation()
  const name = useGraphStore((state) => state.getNode(id)?.data.name)
  const operator = useGraphStore((state) => state.getNode(id)?.data.label)
  // The step may have been deleted since.
  if (!operator) return null
  return (
    <button
      type="button"
      className="editor-overview-failed focus-ring"
      onClick={() => inspectNode(id)}
    >
      <OperatorTile name={operator} size="sm" />
      <span>{t('agent.overview.failedStep', { name: name || operator })}</span>
      <ChevronRight aria-hidden />
    </button>
  )
}
