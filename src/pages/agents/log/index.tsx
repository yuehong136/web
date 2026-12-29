import { useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Download, ExternalLink, RefreshCw } from 'lucide-react'
import { useWorkbenchViewport } from '@/components/layout/use-workbench-viewport'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { DetailTemplate } from '@/components/page-templates'
import { InlineStats, type InlineStat } from '@/components/patterns'
import { ListTime } from '@/components/patterns/list-time'
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@/components/ui/resizable'
import { isPipelineFlow } from '@/lib/agent'
import { useAgentLogExport } from './hooks/use-agent-log-export'
import { useAgentLogList } from './hooks/use-agent-log-list'
import { useCanvasPicker } from './hooks/use-canvas-picker'
import { LogEmptyState } from './components/log-empty-state'
import { LogToolbar } from './components/log-toolbar'
import { SessionDetailPane } from './components/session-detail-pane'
import { SessionListPane } from './components/session-list-pane'

export default function AgentLogsPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const logList = useAgentLogList()
  const canvasPicker = useCanvasPicker()
  const { agentQuery, canExport } = logList
  const exportState = useAgentLogExport()
  const canvasId = logList.params.canvas
  const agent = agentQuery.agent

  const openExplorePath = canvasId
    ? `/agent/${canvasId}/explore${logList.params.sessionId ? `?session=${encodeURIComponent(logList.params.sessionId)}` : ''}`
    : '/agents'

  const handleExport = () => {
    if (!canvasId || !canExport) return
    void exportState.handleExport({
      canvasId,
      agent,
      params: logList.params,
    })
  }

  // Sessions arrive newest first, so page 1 holds the latest one.
  const latest =
    logList.params.page === 1 ? logList.sessions[0]?.update_time : undefined
  const stats: InlineStat[] = agent
    ? [
        {
          key: 'kind',
          label: t('agents.runLogs.kind'),
          value: t(
            isPipelineFlow(agent) ? 'agents.kindPipeline' : 'agents.kindAgent',
          ),
        },
        ...(latest
          ? [
              {
                key: 'latest',
                label: t('agents.runLogs.latest'),
                value: <ListTime value={latest} />,
              },
            ]
          : []),
      ]
    : []

  const { wide } = useWorkbenchViewport()
  const list = (
    <SessionListPane
      params={logList.params}
      pageSessions={logList.sessions}
      sessions={logList.sessions}
      total={logList.total}
      isLoading={logList.query.isLoading}
      isError={logList.query.isError}
      isFiltered={logList.isStatusFiltered}
      onChange={logList.setParams}
      onRetry={() => {
        void logList.query.refetch()
      }}
      onOpenExplore={() => navigate(openExplorePath)}
    />
  )
  const detail = (
    <SessionDetailPane
      key={logList.actor}
      canvasId={logList.actor && agent ? canvasId : undefined}
      sessionId={logList.params.sessionId}
    />
  )
  return (
    <DetailTemplate
      title={t('agents.logs')}
      crumbs={[{ label: t('agents.center'), to: '/agents' }]}
      count={canvasId ? logList.total : undefined}
      countLabel={
        canvasId
          ? t('agents.runLogs.sessionCount', { count: logList.total })
          : undefined
      }
      subline={stats.length ? <InlineStats items={stats} /> : undefined}
      actions={
        canvasId
          ? [
              {
                key: 'refresh',
                label: t('common.refresh'),
                icon: <RefreshCw aria-hidden="true" />,
                iconOnly: true,
                variant: 'ghost',
                size: 'icon',
                onSelect: () => {
                  void logList.query.refetch()
                  void agentQuery.refetch()
                },
              },
              ...(canExport
                ? [
                    {
                      key: 'export',
                      label: t('common.export'),
                      icon: <Download aria-hidden="true" />,
                      variant: 'ghost' as const,
                      pending: exportState.isExporting,
                      onSelect: handleExport,
                    },
                  ]
                : []),
              {
                key: 'explore',
                label: t('agents.runLogs.openExplore'),
                icon: <ExternalLink aria-hidden="true" />,
                variant: 'ghost',
                primary: true,
                onSelect: () => navigate(openExplorePath),
              },
            ]
          : null
      }
      toolbar={
        <LogToolbar
          showFilters={canExport}
          agent={agent}
          params={logList.params}
          onChange={logList.setParams}
        />
      }
      bodyScroll={canvasId ? 'none' : 'auto'}
    >
      {!canvasId ? (
        <LogEmptyState
          recentAgents={canvasPicker.recentAgents}
          onSelectAgent={(canvas) => logList.setParams({ canvas, page: 1 })}
        />
      ) : !wide ? (
        <>
          {list}
          <Sheet
            open={Boolean(logList.params.sessionId)}
            onOpenChange={(open) => {
              if (!open) logList.setParams({ sessionId: undefined })
            }}
          >
            <SheetContent className="flex w-full flex-col gap-space-sm px-0 pb-0 sm:max-w-2xl">
              <SheetTitle className="px-space-md">
                {t('agent.logDetail.defaultTitle')}
              </SheetTitle>
              <div className="min-h-0 flex-1">{detail}</div>
            </SheetContent>
          </Sheet>
        </>
      ) : (
        <ResizablePanelGroup
          orientation="horizontal"
          className="min-h-0 flex-1"
        >
          <ResizablePanel
            defaultSize="24%"
            minSize="18rem"
            maxSize="45%"
            className="min-w-0"
          >
            {list}
          </ResizablePanel>
          <ResizableHandle className="w-px bg-line-subtle transition-colors hover:bg-line-strong" />
          <ResizablePanel defaultSize="76%" minSize="52%" className="min-w-0">
            {detail}
          </ResizablePanel>
        </ResizablePanelGroup>
      )}
    </DetailTemplate>
  )
}
