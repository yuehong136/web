import { ModelOwner } from '@/hooks/model-owner'
import { useCallback, useEffect, useState } from 'react'
import { usePageEntityTitle } from '@/components/layout/route-document'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ReactFlowProvider } from '@xyflow/react'
import { StudioPageTemplate } from '@/components/page-templates'
import {
  AppScene,
  PageErrorState,
  PageLoadingState,
} from '@/components/patterns'
import { useSetModalState } from '@/hooks/common-hooks'
import {
  buildAgentCanvasPath,
  isPipelineFlow,
  resolveLocalizedText,
} from '@/lib/agent'
import { downloadJsonFile } from '@/lib/download'
import { toast } from '@/lib/toast'
import { AgentDialogueMode, BeginId } from './constant'
import { renameDraft, useAgentDraft } from './draft'
import useGraphStore from './store'
import { useFetchDataOnMount } from './hooks/use-fetch-data'
import { useAgentDeliveryToken } from './hooks/use-agent-delivery-token'
import { useWatchAgentChange } from './hooks/use-watch-agent-change'
import { useBuildWebhookUrl } from './hooks/use-build-webhook-url'
import { useSaveGraph } from './hooks/use-save-graph'
import { buildAgentShareUrl } from './share/access'
import { useWidgetSettings } from './share/use-widget-settings'
import { widgetSettingsGlobalKey } from './share/widget-settings'
import AgentCanvas from './canvas'
import { NODE_ORIGIN } from './canvas/viewport'
import { AgentEditorHeader } from './components/agent-editor-header'
import { EditorRuntimeRail } from './components/editor-runtime-rail'
import { LeaveAgentDialog } from './components/leave-agent-dialog'
import { SaveStatus } from './components/save-status'
import { onDemandPanel } from './components/on-demand-panel'
import {
  AgentRuntimeStatus,
  RuntimeWorkbenchView,
  type RuntimeWorkbenchSummary,
} from './features/runtime-workbench/types'
import {
  PipelineWorkbenchView,
  type PipelineWorkbenchSummary,
} from './features/pipeline-workbench/types'
import { VersionEntry } from './version-dialog/entry'
import { exportDsl } from './utils/dsl-bridge'

// Opened now and then from the side panel; each loads at that moment.
const WebhookSheet = onDemandPanel(async () => ({
  default: (await import('./webhook-sheet')).WebhookSheet,
}))
const ShareEmbedDialog = onDemandPanel(async () => ({
  default: (await import('./share/share-embed-dialog')).ShareEmbedDialog,
}))
const GlobalVariableSheet = onDemandPanel(async () => ({
  default: (await import('./global-variable-sheet')).GlobalVariableSheet,
}))
const SettingDialog = onDemandPanel(async () => ({
  default: (await import('./setting-dialog')).SettingDialog,
}))

export default function AgentEditorPage() {
  const { id } = useParams()
  return <AgentEditorSession key={id} />
}

function AgentEditorSession() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const { id = '' } = useParams<{ id: string }>()
  const { flowDetail, loading, hydrated } = useFetchDataOnMount()
  const { saveGraph, buildDslData, loading: saving } = useSaveGraph(id)
  const editorMode: 'agent' | 'pipeline' = isPipelineFlow(flowDetail)
    ? 'pipeline'
    : 'agent'
  const deliveryToken = useAgentDeliveryToken(
    Boolean(flowDetail?.id) && editorMode === 'agent',
  )
  const saveDraft = useWatchAgentChange(hydrated)
  const webhookUrl = useBuildWebhookUrl()

  const typedTitle = useAgentDraft((state) => state.title)
  const justSavedTitle = useAgentDraft((state) => state.savedTitle)
  const savedTitle =
    justSavedTitle ??
    (flowDetail?.title
      ? resolveLocalizedText(
          flowDetail.title,
          t('agent.unnamedAsset', '未命名资产'),
        )
      : '')
  const title = typedTitle ?? savedTitle
  usePageEntityTitle(title)
  const { saveWidgetSettings, savingWidgetSettings } = useWidgetSettings(
    id,
    title,
  )
  const [versionsOpen, setVersionsOpen] = useState<'publish' | 'history'>()
  const [webhookOpen, setWebhookOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [globalVariablesOpen, setGlobalVariablesOpen] = useState(false)
  const [publishedShareUrl, setPublishedShareUrl] = useState('')
  const defaultRuntimeView =
    editorMode === 'pipeline'
      ? PipelineWorkbenchView.RUN
      : RuntimeWorkbenchView.RUN
  const [runtimeWorkbenchOpen, setRuntimeWorkbenchOpen] = useState(false)
  const [runtimeWorkbenchView, setRuntimeWorkbenchView] =
    useState<string>(defaultRuntimeView)
  const buildIdleSummary = useCallback(():
    RuntimeWorkbenchSummary | PipelineWorkbenchSummary => {
    if (editorMode === 'pipeline') {
      return {
        status: AgentRuntimeStatus.IDLE,
        currentView: PipelineWorkbenchView.RUN,
        messageCount: 0,
        hasLogs: false,
        outputAvailable: false,
      }
    }
    return {
      status: AgentRuntimeStatus.IDLE,
      currentView: RuntimeWorkbenchView.RUN,
      messageCount: 0,
      hasLogs: false,
    }
  }, [editorMode])
  const [runtimeSummary, setRuntimeSummary] = useState<
    RuntimeWorkbenchSummary | PipelineWorkbenchSummary
  >(buildIdleSummary)
  const settingState = useSetModalState(false)

  const resetInputs0 = [buildIdleSummary, defaultRuntimeView, editorMode]
  const [previousInputs0, setPreviousInputs0] = useState<unknown[] | null>(null)
  if (
    previousInputs0 === null ||
    resetInputs0.some(
      (value, index) => !Object.is(value, previousInputs0[index]),
    )
  ) {
    setPreviousInputs0(resetInputs0)

    setRuntimeWorkbenchOpen(false)
    setRuntimeWorkbenchView(defaultRuntimeView)
    setRuntimeSummary(buildIdleSummary())
  }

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

  const handleSave = async () => {
    if (!id) {
      return
    }

    await saveGraph(title.trim() || savedTitle)
  }

  const handlePublish = async (note: string) => {
    if (!id) {
      return false
    }

    try {
      const saved = await saveGraph(title.trim() || savedTitle, undefined, {
        release: true,
      })
      if (!saved) {
        toast.error(
          t('agent.editor.publishSaveFailed', '发布失败：当前画布保存未完成'),
        )
        return false
      }

      const betaToken = await deliveryToken.ensureToken()
      const shareUrl = buildAgentShareUrl({
        agentId: id,
        betaToken,
        release: true,
      })

      setPublishedShareUrl(shareUrl)
      toast.success(
        note
          ? t('agent.editor.publishSuccessWithNote', '发布成功：{{note}}', {
              note,
            })
          : t('agent.editor.publishSuccess', '发布成功'),
      )
      return true
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t('agent.editor.publishFailed', '发布失败'),
      )
      return false
    }
  }

  const handleOpenShare = useCallback(async () => {
    setShareOpen(true)
    await deliveryToken.refetch()
  }, [deliveryToken])

  const openRuntimeWorkbench = useCallback(
    (view?: string) => {
      let nextView = view || defaultRuntimeView
      if (!view && editorMode === 'agent') {
        const begin = useGraphStore.getState().getNode(BeginId)?.data.form
        // A conversational agent without setup is ready to receive its first
        // question. Reopening a run should also lead back to its answer.
        if (
          runtimeSummary.messageCount ||
          (begin &&
            (!begin.mode || begin.mode === AgentDialogueMode.Conversational) &&
            !Object.keys(begin.inputs ?? {}).length)
        ) {
          nextView = RuntimeWorkbenchView.CONVERSATION
        }
      } else if (
        !view &&
        runtimeSummary.hasLogs &&
        (runtimeSummary.status === AgentRuntimeStatus.RUNNING ||
          runtimeSummary.status === AgentRuntimeStatus.PREPARING)
      ) {
        nextView = PipelineWorkbenchView.LOG
      }

      setRuntimeWorkbenchView(nextView)
      setRuntimeWorkbenchOpen(true)
    },
    [
      defaultRuntimeView,
      editorMode,
      runtimeSummary.hasLogs,
      runtimeSummary.messageCount,
      runtimeSummary.status,
    ],
  )

  if (loading) {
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

  return (
    <ModelOwner.Provider value={flowDetail.user_id || undefined}>
      <StudioPageTemplate
        toolbar={
          <AgentEditorHeader
            flow={flowDetail}
            kind={editorMode === 'pipeline' ? 'workflow' : 'agent'}
            title={title}
            onTitleChange={(nextTitle) => renameDraft(nextTitle, savedTitle)}
            saveStatus={
              <SaveStatus
                updatedAt={flowDetail.update_time}
                onRetry={() => void saveDraft()}
              />
            }
            runtimeStatus={runtimeSummary.status}
            saving={saving}
            onBack={() => navigate('/agents')}
            onSave={() => void handleSave()}
            onExport={() =>
              downloadJsonFile(
                exportDsl(buildDslData()),
                `${title || 'agent'}.json`,
              )
            }
            onOpenHistory={
              editorMode === 'agent'
                ? () => setVersionsOpen('history')
                : undefined
            }
            onRun={() => openRuntimeWorkbench()}
          />
        }
      >
        <ReactFlowProvider nodeOrigin={NODE_ORIGIN}>
          <AgentCanvas
            editorMode={editorMode}
            rail={
              <EditorRuntimeRail
                flow={flowDetail}
                editorMode={editorMode}
                autosaveLabel={<SaveStatus compact />}
                runtimeSummary={runtimeSummary}
                onOpenRuntime={openRuntimeWorkbench}
                onOpenExplore={() => navigate(`/agent/${id}/explore`)}
                onOpenVersions={() => setVersionsOpen('publish')}
                onOpenWebhook={() => setWebhookOpen(true)}
                onOpenSettings={settingState.showModal}
                onOpenShare={() => void handleOpenShare()}
                onOpenVariables={() => setGlobalVariablesOpen(true)}
              />
            }
            runtimeWorkbenchOpen={runtimeWorkbenchOpen}
            runtimeWorkbenchView={runtimeWorkbenchView}
            onRuntimeWorkbenchOpenChange={setRuntimeWorkbenchOpen}
            onRuntimeWorkbenchViewChange={setRuntimeWorkbenchView}
            onRuntimeSummaryChange={setRuntimeSummary}
          />
        </ReactFlowProvider>
      </StudioPageTemplate>

      <LeaveAgentDialog save={saveDraft} />

      {versionsOpen ? (
        <VersionEntry
          canvasId={id}
          hideModal={() => setVersionsOpen(undefined)}
          title={
            title ||
            resolveLocalizedText(
              flowDetail.title,
              t('agent.unnamedAsset', '未命名资产'),
            )
          }
          initialTab={versionsOpen}
          canvasCategory={flowDetail.canvas_category}
          draft={buildDslData}
          isPublished={Boolean(flowDetail.release)}
          lastPublishedAt={
            flowDetail.last_publish_time || flowDetail.release_time
          }
          publishLoading={saving || deliveryToken.isLoading}
          publishedShareUrl={publishedShareUrl}
          tokenReady={Boolean(deliveryToken.token)}
          onPublish={handlePublish}
          onOpenWebhook={() => {
            setVersionsOpen(undefined)
            setWebhookOpen(true)
          }}
          onOpenExplore={() => navigate(`/agent/${id}/explore`)}
        />
      ) : null}

      {shareOpen ? (
        <ShareEmbedDialog
          open={shareOpen}
          onOpenChange={setShareOpen}
          agentId={id}
          title={
            title ||
            resolveLocalizedText(
              flowDetail.title,
              t('agent.unnamedAsset', '未命名资产'),
            )
          }
          betaToken={deliveryToken.token}
          releaseDefault={Boolean(flowDetail.release)}
          initialWidgetSettings={
            flowDetail.dsl?.globals?.[widgetSettingsGlobalKey]
          }
          onSaveWidgetSettings={saveWidgetSettings}
          savingWidgetSettings={savingWidgetSettings}
          tokenLoading={deliveryToken.isLoading}
          tokenError={deliveryToken.isError}
          onRefreshToken={() => {
            void deliveryToken.refetch()
          }}
        />
      ) : null}

      {webhookOpen ? (
        <WebhookSheet
          hideModal={() => setWebhookOpen(false)}
          webhookUrl={webhookUrl}
          flow={flowDetail}
        />
      ) : null}

      {globalVariablesOpen && editorMode === 'agent' ? (
        <GlobalVariableSheet hideModal={setGlobalVariablesOpen} />
      ) : null}

      {settingState.visible ? (
        <SettingDialog
          agentId={id}
          title={
            title ||
            resolveLocalizedText(
              flowDetail.title,
              t('agent.unnamedAsset', '未命名资产'),
            )
          }
          description={resolveLocalizedText(flowDetail.description, '')}
          hideModal={settingState.hideModal}
          onSaved={(nextTitle) => renameDraft(nextTitle, nextTitle)}
        />
      ) : null}
    </ModelOwner.Provider>
  )
}
