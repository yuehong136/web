import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { VersionTrigger } from '../version-dialog/entry'
import { SectionCard } from '@/components/patterns'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { StatusDot } from '@/components/studio/collection-identity'
import { formatTimestampDetailed } from '@/lib/utils'
import { isPipelineFlow, resolveLocalizedText } from '@/lib/agent'
import { Operator } from '../constant'
import useGraphStore from '../store'
import type { AgentFlow } from '@/types/agent'
import {
  AgentRuntimeStatus,
  RuntimeWorkbenchView,
  type RuntimeWorkbenchSummary,
} from '../features/runtime-workbench/types'
import { RUNTIME_STATUS_LABEL, RUNTIME_STATUS_TONE } from './runtime-status'
import {
  PipelineWorkbenchView,
  type PipelineWorkbenchSummary,
} from '../features/pipeline-workbench/types'
import {
  Activity,
  Compass,
  Copy,
  Database,
  History,
  Link2,
  MessageSquareCode,
  Play,
  Settings2,
} from 'lucide-react'

type RuntimeRailSummary = RuntimeWorkbenchSummary | PipelineWorkbenchSummary

interface EditorRuntimeRailProps {
  flow?: AgentFlow
  editorMode: 'agent' | 'pipeline'
  autosaveLabel?: ReactNode
  runtimeSummary: RuntimeRailSummary
  onOpenRuntime: (view?: string) => void
  onOpenExplore: () => void
  onOpenVersions: () => void
  onOpenWebhook: () => void
  onOpenSettings: () => void
  onOpenShare: () => void
  onOpenVariables: () => void
}

const isPipelineSummary = (
  summary: RuntimeRailSummary,
): summary is PipelineWorkbenchSummary => 'outputAvailable' in summary

export function EditorRuntimeRail({
  flow,
  editorMode,
  autosaveLabel,
  runtimeSummary,
  onOpenRuntime,
  onOpenExplore,
  onOpenVersions,
  onOpenWebhook,
  onOpenSettings,
  onOpenShare,
  onOpenVariables,
}: EditorRuntimeRailProps) {
  const { t } = useTranslation()
  const title = resolveLocalizedText(flow?.title, t('agent.unnamedAsset'))
  const description = resolveLocalizedText(
    flow?.description,
    editorMode === 'pipeline'
      ? t('agent.embedRail.pipelineDescription')
      : t('agent.embedRail.agentDescription'),
  )
  // The saved flow can lag behind keyboard and context-menu edits.
  const nodeCount = useGraphStore((state) =>
    state.nodes.reduce(
      (count, node) =>
        node.data.label === Operator.Note ||
        node.data.label === Operator.Placeholder
          ? count
          : count + 1,
      0,
    ),
  )
  const edgeCount = useGraphStore((state) => state.edges.length)
  const pipelineSummary = isPipelineSummary(runtimeSummary)
    ? runtimeSummary
    : undefined
  const isPipeline = editorMode === 'pipeline'

  return (
    <div className="grid h-full min-h-0 auto-rows-max gap-space-lg overflow-y-auto overscroll-contain p-space-lg pb-space-2xl">
      <SectionCard
        title={t('agent.editorRuntimeRail.currentAsset')}
        padding="default"
        className="min-h-0"
      >
        <div className="space-y-space-md">
          <div className="flex items-start gap-space-sm">
            <EntityAvatar
              name={title}
              src={flow?.avatar}
              seed={flow?.id}
              badge={isPipeline ? 'workflow' : 'agent'}
              size="lg"
            />
            <div className="min-w-0">
              <p className="text-base font-semibold break-words text-fg">
                {title}
              </p>
              <p className="mt-space-xs text-sm text-fg-muted">{description}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-space-sm text-sm">
            <div className="rounded-radius-lg bg-sunken p-space-sm">
              <p className="text-fg-subtle">{t('agent.embedRail.type')}</p>
              <p className="mt-space-xs font-medium text-fg">
                {isPipelineFlow(flow) ? t('agent.pipeline') : t('agent.agent')}
              </p>
            </div>
            <div className="rounded-radius-lg bg-sunken p-space-sm">
              <p className="text-fg-subtle">
                {t('agent.editorRuntimeRail.saveStatus')}
              </p>
              <p className="mt-space-xs font-medium text-fg">
                {autosaveLabel || t('agent.editor.autosavePending')}
              </p>
            </div>
            <div className="rounded-radius-lg bg-sunken p-space-sm">
              <p className="text-fg-subtle">{t('agent.embedRail.nodes')}</p>
              <p className="mt-space-xs font-medium text-fg">{nodeCount}</p>
            </div>
            <div className="rounded-radius-lg bg-sunken p-space-sm">
              <p className="text-fg-subtle">{t('agent.embedRail.edges')}</p>
              <p className="mt-space-xs font-medium text-fg">{edgeCount}</p>
            </div>
          </div>
          {flow?.update_time ? (
            <p className="text-xs text-fg-subtle">
              {t('agent.editorRuntimeRail.recentlyUpdatedAt', {
                time: formatTimestampDetailed(flow.update_time),
              })}
            </p>
          ) : null}
        </div>
      </SectionCard>

      <SectionCard
        title={t(
          isPipeline ? 'agent.pipelineWorkbench' : 'agent.runtimeWorkbench',
        )}
        padding="default"
        className="min-h-0"
      >
        <div className="space-y-space-md">
          <div className="flex items-center justify-between gap-space-sm">
            <div className="min-w-0">
              <p className="text-sm font-medium text-fg">
                {t(
                  isPipeline
                    ? 'agent.embedRail.pipelineRun'
                    : 'agent.embedRail.agentRun',
                )}
              </p>
              <p className="mt-space-xs text-sm text-fg-muted">
                {runtimeSummary.status === AgentRuntimeStatus.RUNNING
                  ? t('agent.embedRail.runningDescription')
                  : runtimeSummary.lastRunAt
                    ? t('agent.embedRail.lastRunAt', {
                        time: formatTimestampDetailed(runtimeSummary.lastRunAt),
                      })
                    : isPipeline
                      ? t('agent.editorRuntimeRail.pipelineIdleDescription')
                      : t('agent.embedRail.agentIdleDescription')}
              </p>
            </div>
            <StatusDot
              tone={RUNTIME_STATUS_TONE[runtimeSummary.status]}
              label={t(RUNTIME_STATUS_LABEL[runtimeSummary.status])}
              className="shrink-0"
            />
          </div>

          {runtimeSummary.lastError ? (
            <div className="rounded-radius-md border border-danger-line bg-danger-soft px-space-sm py-space-xs text-xs text-danger-fg">
              {runtimeSummary.lastError}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-space-sm text-sm">
            <div className="rounded-radius-lg bg-sunken p-space-sm">
              <p className="text-fg-subtle">
                {t(
                  isPipeline
                    ? 'agent.embedRail.nodeEvents'
                    : 'agent.runtime.messages',
                )}
              </p>
              <p className="mt-space-xs font-medium text-fg">
                {runtimeSummary.messageCount}
              </p>
            </div>
            <div className="rounded-radius-lg bg-sunken p-space-sm">
              <p className="text-fg-subtle">
                {t(isPipeline ? 'agent.runtime.output' : 'agent.runtime.logs')}
              </p>
              <p className="mt-space-xs font-medium text-fg">
                {isPipeline
                  ? pipelineSummary?.outputAvailable
                    ? pipelineSummary.resultPath
                      ? t('agent.embedRail.canOpen')
                      : t('agent.embedRail.canDownload')
                    : t('agent.embedRail.none')
                  : runtimeSummary.hasLogs
                    ? t('agent.embedRail.available')
                    : t('agent.embedRail.none')}
              </p>
            </div>
          </div>

          <div className="grid gap-space-sm">
            {isPipeline ? (
              <>
                <Button
                  onClick={() => onOpenRuntime(PipelineWorkbenchView.RUN)}
                >
                  <Play className="mr-space-xs h-4 w-4" />
                  {t('agent.embedRail.uploadAndRunPipeline')}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => onOpenRuntime(PipelineWorkbenchView.LOG)}
                  disabled={!runtimeSummary.hasLogs}
                >
                  {t('agent.embedRail.viewDataflowTimeline')}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => onOpenRuntime(PipelineWorkbenchView.OUTPUT)}
                  disabled={!pipelineSummary?.outputAvailable}
                >
                  <Database className="mr-space-xs h-4 w-4" />
                  {t('agent.embedRail.viewResultOutput')}
                </Button>
              </>
            ) : (
              <>
                <Button onClick={() => onOpenRuntime(RuntimeWorkbenchView.RUN)}>
                  <Play className="mr-space-xs h-4 w-4" />
                  {t('agent.embedRail.openWorkbench')}
                </Button>
                <Button
                  variant="outline"
                  onClick={() =>
                    onOpenRuntime(RuntimeWorkbenchView.CONVERSATION)
                  }
                >
                  {t('agent.embedRail.continueConversation')}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => onOpenRuntime(RuntimeWorkbenchView.LOG)}
                  disabled={!runtimeSummary.hasLogs}
                >
                  {t('agent.embedRail.viewNodeLogs')}
                </Button>
              </>
            )}
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title={t(
          isPipeline
            ? 'agent.embedRail.configTitle'
            : 'agent.embedRail.deliveryTitle',
        )}
        padding="default"
        className="min-h-0"
      >
        <div className="grid gap-space-sm">
          {!isPipeline ? (
            <>
              <Button variant="outline" onClick={onOpenExplore}>
                <Compass className="mr-space-xs h-4 w-4" />
                {t('agent.embedRail.explore')}
              </Button>
              <VersionTrigger variant="outline" onOpen={onOpenVersions}>
                <History className="mr-space-xs h-4 w-4" />
                {t('agent.embedRail.publish')}
              </VersionTrigger>
              <Button variant="outline" onClick={onOpenWebhook}>
                <Link2 className="mr-space-xs h-4 w-4" />
                {t('agent.embedRail.webhook')}
              </Button>
              <Button variant="outline" onClick={onOpenShare}>
                <Copy className="mr-space-xs h-4 w-4" />
                {t('agent.editorRuntimeRail.share')}
              </Button>
              <Button variant="outline" onClick={onOpenVariables}>
                <MessageSquareCode className="mr-space-xs h-4 w-4" />
                {t('agent.embedRail.variables')}
              </Button>
            </>
          ) : null}
          <Button
            variant="ghost"
            className="bg-sunken text-fg-muted hover:text-fg"
            onClick={onOpenSettings}
          >
            <Settings2 className="mr-space-xs h-4 w-4" />
            {t('agent.embedRail.settings')}
          </Button>
        </div>
      </SectionCard>

      <SectionCard
        title={t('agent.editorRuntimeRail.recentActivity')}
        padding="default"
        className="min-h-0"
      >
        <div className="space-y-space-sm text-sm">
          <div className="flex items-start gap-space-sm rounded-radius-lg bg-sunken p-space-sm">
            <Activity className="mt-[2px] h-icon-sm w-icon-sm shrink-0 text-accent-fg" />
            <div className="min-w-0">
              <p className="font-medium text-fg">
                {t(
                  runtimeSummary.lastRunAt
                    ? 'agent.editorRuntimeRail.recentRun'
                    : 'agent.editorRuntimeRail.waitingFirstRun',
                )}
              </p>
              <p className="mt-space-2xs text-fg-muted">
                {runtimeSummary.lastRunAt
                  ? formatTimestampDetailed(runtimeSummary.lastRunAt)
                  : isPipeline
                    ? t('agent.editorRuntimeRail.pipelineActivityDescription')
                    : t('agent.editorRuntimeRail.agentActivityDescription')}
              </p>
            </div>
          </div>
          <div className="rounded-radius-lg bg-sunken p-space-sm">
            <p className="text-fg-subtle">
              {t('agent.editorRuntimeRail.saveStatus')}
            </p>
            <p className="mt-space-xs font-medium text-fg">
              {autosaveLabel || t('agent.editor.autosavePending')}
            </p>
          </div>
          {flow?.update_time ? (
            <div className="rounded-radius-lg bg-sunken p-space-sm">
              <p className="text-fg-subtle">{t('agent.center.updateTime')}</p>
              <p className="mt-space-xs font-medium text-fg">
                {formatTimestampDetailed(flow.update_time)}
              </p>
            </div>
          ) : null}
        </div>
      </SectionCard>
    </div>
  )
}
