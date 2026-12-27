import { useCallback, useEffect, useId, type RefCallback } from 'react'
import { ReactFlowProvider } from '@xyflow/react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { isPipelineFlow } from '@/lib/agent'
import AgentCanvas from '../canvas'
import { NODE_ORIGIN } from '../canvas/viewport'
import { AgentEditorHeader } from '../components/agent-editor-header'
import { EditorOverview } from '../components/editor-overview'
import { SaveStatus } from '../components/save-status'
import { trackDraft, useAgentDraft } from '../draft'
import { useAgentTitle } from '../hooks/use-agent-title'
import { useEditorOverview } from '../hooks/use-editor-overview'
import { useEditorPanels } from '../hooks/use-editor-panels'
import { useFetchDataOnMount } from '../hooks/use-fetch-data'
import { useGraphIssues } from '../hooks/use-graph-issues'
import { useRuntimePanel } from '../hooks/use-runtime-panel'
import { useSaveGraph } from '../hooks/use-save-graph'
import useGraphStore from '../store'
import { EmbedShell, EmbedWaitingHost } from './embed-shell'
import type { EmbedAccess } from './use-embed-access'
import type { useEmbedBridge } from './use-embed-bridge'

interface EmbedAuthorisedProps {
  access: EmbedAccess
  containerRef: RefCallback<HTMLDivElement>
  postToParent: ReturnType<typeof useEmbedBridge>['postToParent']
  triggerSaveRef: React.MutableRefObject<() => void>
}

/**
 * Authorized view: JWT is in place via apiClient patch, so the canvas can
 * be mounted with the real data fetch and save chain. The header, the menu,
 * the overview and the dialogs are those of the full editor, cut down to what
 * the host allows in `show`; only true route exits are bridged to the host.
 * Sharing is never offered: an embedded surface must not hand on links.
 */
export function EmbedAuthorised({
  access: { show, hideRail, parentOrigin },
  containerRef,
  postToParent,
  triggerSaveRef,
}: EmbedAuthorisedProps) {
  const { t } = useTranslation()
  const { id = '' } = useParams<{ id: string }>()
  const { flowDetail, loading } = useFetchDataOnMount()
  const { saveGraph, buildDslData, loading: saving } = useSaveGraph(id)
  const mode = isPipelineFlow(flowDetail) ? 'pipeline' : 'agent'
  const agentMode = mode === 'agent'
  const { title, savedTitle, setTitle } = useAgentTitle(flowDetail)

  const replaced = useAgentDraft((state) => state.replaced)

  // Nothing is saved by itself in here, so the header has to tell.
  useEffect(
    () =>
      useGraphStore.subscribe((state, previous) => {
        if (state.nodes !== previous.nodes || state.edges !== previous.edges)
          trackDraft()
      }),
    [],
  )

  const nextTitle = title.trim() || savedTitle || t('agent.unnamedAsset')
  const reportSave = useCallback(
    (saved: boolean) =>
      postToParent(
        saved
          ? { type: 'save-success', agentId: id, title: nextTitle }
          : { type: 'save-error', error: t('common.saveFailed') },
      ),
    [id, nextTitle, postToParent, t],
  )
  const handleSave = useCallback(async () => {
    if (id) reportSave(!!(await saveGraph(nextTitle)))
  }, [id, nextTitle, reportSave, saveGraph])

  useEffect(() => {
    triggerSaveRef.current = () => {
      void handleSave()
    }
  }, [handleSave, triggerSaveRef])

  const runtime = useRuntimePanel(mode)
  const variables =
    agentMode && show.has('variables') ? flowDetail?.dsl.variables : undefined
  const issues = useGraphIssues(
    !!flowDetail,
    buildDslData,
    flowDetail?.dsl.variables,
  )
  const overviewId = useId()
  const overview = useEditorOverview({
    worthReading:
      issues && (issues.length > 0 || Object.keys(variables ?? {}).length > 0),
    ran: !!runtime.summary.lastRunAt,
    closeRun: () => runtime.setOpen(false),
  })
  const openExplore = () =>
    postToParent({ type: 'navigate-request', target: 'explore' })
  const { panels, ...open } = useEditorPanels({
    id,
    flow: flowDetail,
    mode,
    title,
    saving,
    buildDslData,
    onOpenExplore: openExplore,
    onRestored: reportSave,
    embedded: true,
  })

  if (loading || !flowDetail?.id) {
    return (
      <EmbedShell>
        <EmbedWaitingHost parentOrigin={parentOrigin} />
      </EmbedShell>
    )
  }

  const allow = (allowed: boolean, action: () => void) =>
    allowed ? action : undefined
  const runs = show.has('run')

  const toolbar = (
    <AgentEditorHeader
      flow={flowDetail}
      kind={agentMode ? 'agent' : 'workflow'}
      title={title}
      onTitleChange={setTitle}
      saveStatus={
        <SaveStatus
          updatedAt={flowDetail.update_time}
          onRetry={() => void handleSave()}
        />
      }
      runtimeStatus={runtime.summary.status}
      saving={saving}
      problems={issues?.length ?? 0}
      onBack={allow(show.has('nav'), () =>
        postToParent({ type: 'navigate-request', target: 'back' }),
      )}
      onSave={() => void handleSave()}
      onRun={allow(runs, () => runtime.openRuntime())}
      onPublish={allow(agentMode && show.has('publish'), open.openPublish)}
      overview={
        hideRail
          ? undefined
          : {
              id: overviewId,
              shown: overview.shown,
              onToggle: overview.toggle,
            }
      }
      menu={{
        run: runtime.summary,
        onOpenRuntime: runs ? runtime.openRuntime : undefined,
        onOpenExplore: allow(agentMode && show.has('nav'), openExplore),
        onOpenVariables: allow(
          agentMode && show.has('variables'),
          open.openVariables,
        ),
        onOpenSettings: allow(show.has('settings'), open.openSettings),
        onOpenWebhook: allow(
          agentMode && show.has('webhook'),
          open.openWebhook,
        ),
        onOpenHistory: allow(show.has('publish'), open.openHistory),
      }}
    />
  )

  return (
    <>
      <div ref={containerRef} className="h-screen w-screen">
        <EmbedShell toolbar={toolbar}>
          {/* The graph fits itself into the room the overview leaves, once. */}
          {issues && (
            <ReactFlowProvider key={replaced} nodeOrigin={NODE_ORIGIN}>
              <AgentCanvas
                editorMode={mode}
                rail={
                  hideRail ? undefined : (
                    <EditorOverview
                      id={overviewId}
                      issues={issues}
                      run={runs ? runtime.summary : undefined}
                      variables={variables}
                      onOpenRuntime={runtime.openRuntime}
                      onOpenVariables={open.openVariables}
                      onClose={overview.close}
                    />
                  )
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
        </EmbedShell>
      </div>

      {panels}
    </>
  )
}
