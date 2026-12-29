import { ModelOwner } from '@/hooks/model-owner'
import { useEffect, useId } from 'react'
import { usePageEntityTitle } from '@/components/layout/route-document'
import { useLocation, useNavigate, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ReactFlowProvider } from '@xyflow/react'
import { StudioPageTemplate } from '@/components/page-templates'
import {
  AppScene,
  PageErrorState,
  PageLoadingState,
} from '@/components/patterns'
import { buildAgentCanvasPath, isPipelineFlow } from '@/lib/agent'
import { toast } from '@/lib/toast'
import AgentCanvas from './canvas'
import { NODE_ORIGIN } from './canvas/viewport'
import { AgentEditorHeader } from './components/agent-editor-header'
import { EditorOverview } from './components/editor-overview'
import { LeaveAgentDialog } from './components/leave-agent-dialog'
import { SaveStatus } from './components/save-status'
import { useAuthStore } from '@/stores/auth'
import { isOwnAgent } from '@/pages/agents/agent-identity'
import { SharedAgentCanvas } from './components/shared-agent-canvas'
import { useAgentDraft, type HydratedGraph } from './draft'
import type { IFlow } from './types'
import { useAgentTitle } from './hooks/use-agent-title'
import { useEditorOverview } from './hooks/use-editor-overview'
import { useEditorPanels } from './hooks/use-editor-panels'
import { useFetchDataOnMount } from './hooks/use-fetch-data'
import { useGraphIssues } from './hooks/use-graph-issues'
import { useRuntimePanel } from './hooks/use-runtime-panel'
import { useSaveGraph } from './hooks/use-save-graph'
import { useWatchAgentChange } from './hooks/use-watch-agent-change'
import { downloadDsl } from './utils/download-dsl'

export default function AgentEditorPage() {
  const { id } = useParams()
  const actor = useAuthStore((state) => state.user?.id)
  return <AgentEditorSession key={JSON.stringify([id, actor])} actor={actor} />
}

function AgentEditorSession({ actor }: { actor: string | undefined }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const { flowDetail, loading, hydrated } = useFetchDataOnMount()
  useEffect(() => {
    if (!flowDetail?.id) {
      return
    }

    const expectedPath = buildAgentCanvasPath(flowDetail.id, flowDetail)
    const currentPath = `${location.pathname}${location.search}`

    if (currentPath !== expectedPath) {
      navigate(expectedPath, { replace: true })
    }
  }, [flowDetail, location.pathname, location.search, navigate])

  if (loading || !actor) {
    return (
      <PageLoadingState
        scene={AppScene.STUDIO}
        title={t('agent.editor.openingTitle', '正在打开 Agent 编辑器')}
        description={t(
          'agent.editor.openingDescription',
          '正在加载画布、节点配置和运行状态。',
        )}
      />
    )
  }

  if (!flowDetail?.id) {
    return (
      <PageErrorState
        titleAs="h1"
        scene={AppScene.STUDIO}
        title={t('agent.editor.notFoundTitle', '未找到 Agent 资产')}
        description={t(
          'agent.editor.notFoundDescription',
          '请从智能体列表重新打开，或确认当前资产仍然可用。',
        )}
        onRetry={() => navigate('/agents')}
        retryLabel={t('agent.editor.backToList', '返回智能体列表')}
      />
    )
  }

  // A reader never mounts the editor's save queue, shortcuts or publish panels.
  if (!isOwnAgent(flowDetail, actor)) {
    return <SharedAgentCanvas flow={flowDetail} />
  }

  return <OwnedAgentEditor flowDetail={flowDetail} hydrated={hydrated} />
}

function OwnedAgentEditor({
  flowDetail,
  hydrated,
}: {
  flowDetail: IFlow
  hydrated: HydratedGraph
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const id = flowDetail.id
  const { saveGraph, buildDslData, loading: saving } = useSaveGraph(id)
  const mode = isPipelineFlow(flowDetail) ? 'pipeline' : 'agent'
  const agentMode = mode === 'agent'
  const saveDraft = useWatchAgentChange(hydrated)
  const replaced = useAgentDraft((state) => state.replaced)

  const { title, savedTitle, setTitle } = useAgentTitle(flowDetail)
  usePageEntityTitle(title)

  const runtime = useRuntimePanel(mode)
  const variables = agentMode ? flowDetail.dsl.variables : undefined
  const issues = useGraphIssues(true, buildDslData, variables)
  const overviewId = useId()
  const overview = useEditorOverview({
    worthReading:
      issues && (issues.length > 0 || Object.keys(variables ?? {}).length > 0),
    ran: !!runtime.summary.lastRunAt,
    closeRun: () => runtime.setOpen(false),
  })
  const openExplore = () => navigate(`/agent/${id}/explore`)
  const { panels, ...open } = useEditorPanels({
    id,
    flow: flowDetail,
    mode,
    title,
    saving,
    buildDslData,
    onOpenExplore: openExplore,
  })

  return (
    <ModelOwner.Provider value={flowDetail.user_id || undefined}>
      <StudioPageTemplate
        toolbar={
          <AgentEditorHeader
            flow={flowDetail}
            kind={agentMode ? 'agent' : 'workflow'}
            title={title}
            onTitleChange={setTitle}
            saveStatus={
              <SaveStatus
                updatedAt={flowDetail.update_time}
                onRetry={() => void saveDraft()}
              />
            }
            runtimeStatus={runtime.summary.status}
            saving={saving}
            autosaves
            problems={issues?.length ?? 0}
            onBack={() => navigate('/agents')}
            onSave={() => void saveGraph(title.trim() || savedTitle)}
            onRun={() => runtime.openRuntime()}
            onPublish={agentMode ? open.openPublish : undefined}
            onShare={agentMode ? open.openShare : undefined}
            overview={{
              id: overviewId,
              shown: overview.shown,
              onToggle: overview.toggle,
            }}
            menu={{
              run: runtime.summary,
              onOpenRuntime: runtime.openRuntime,
              onOpenSettings: open.openSettings,
              onExport: () => {
                try {
                  downloadDsl(
                    { dsl: buildDslData() },
                    (title || 'agent') + '.json',
                  )
                } catch {
                  toast.error(t('agents.exportFailed'))
                }
              },
              onOpenHistory: open.openHistory,
              ...(agentMode && {
                onOpenExplore: openExplore,
                onOpenVariables: open.openVariables,
                onOpenWebhook: open.openWebhook,
              }),
            }}
          />
        }
      >
        {/* Known before the first paint. The graph fits itself into the room
         * the overview leaves, and does so once. */}
        {issues && (
          // Another version starts over: the forms, steps and run that are open
          // belong to the one before.
          <ReactFlowProvider key={replaced} nodeOrigin={NODE_ORIGIN}>
            <AgentCanvas
              editorMode={mode}
              rail={
                <EditorOverview
                  id={overviewId}
                  issues={issues}
                  run={runtime.summary}
                  variables={variables}
                  onOpenRuntime={runtime.openRuntime}
                  onOpenVariables={open.openVariables}
                  onClose={overview.close}
                />
              }
              railOpen={overview.open}
              onRailCovered={overview.setCovered}
              runtimeWorkbenchOpen={runtime.open}
              runtimeWorkbenchView={runtime.view}
              onRuntimeWorkbenchOpenChange={runtime.setOpen}
              onRuntimeWorkbenchViewChange={runtime.setView}
              onRuntimeSummaryChange={runtime.setSummary}
            />
          </ReactFlowProvider>
        )}
      </StudioPageTemplate>

      <LeaveAgentDialog save={saveDraft} />
      {panels}
    </ModelOwner.Provider>
  )
}
