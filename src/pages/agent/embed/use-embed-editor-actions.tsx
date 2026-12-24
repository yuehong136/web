import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { resolveLocalizedText } from '@/lib/agent'
import { toast } from '@/lib/toast'
import type { AgentFlow } from '@/types/agent'
import { onDemandPanel } from '../components/on-demand-panel'
import { useAgentDeliveryToken } from '../hooks/use-agent-delivery-token'
import { useBuildWebhookUrl } from '../hooks/use-build-webhook-url'
import type { useSaveGraph } from '../hooks/use-save-graph'
import { buildAgentShareUrl } from '../share/access'
import { VersionEntry } from '../version-dialog/entry'

const GlobalVariableSheet = onDemandPanel(async () => ({
  default: (await import('../global-variable-sheet')).GlobalVariableSheet,
}))
const SettingDialog = onDemandPanel(async () => ({
  default: (await import('../setting-dialog')).SettingDialog,
}))
const WebhookSheet = onDemandPanel(async () => ({
  default: (await import('../webhook-sheet')).WebhookSheet,
}))

interface UseEmbedEditorActionsParams {
  id: string
  flow?: AgentFlow
  editorMode: 'agent' | 'pipeline'
  title: string
  saving: boolean
  buildDslData: ReturnType<typeof useSaveGraph>['buildDslData']
  saveGraph: ReturnType<typeof useSaveGraph>['saveGraph']
  onExplore: () => void
  onTitleSaved: (title: string) => void
}

export function useEmbedEditorActions({
  id,
  flow,
  editorMode,
  title,
  saving,
  buildDslData,
  saveGraph,
  onExplore,
  onTitleSaved,
}: UseEmbedEditorActionsParams) {
  const { t } = useTranslation()
  const deliveryToken = useAgentDeliveryToken(
    Boolean(flow?.id) && editorMode === 'agent',
  )
  const webhookUrl = useBuildWebhookUrl()
  const [versionsOpen, setVersionsOpen] = useState(false)
  const [webhookOpen, setWebhookOpen] = useState(false)
  const [globalVariablesOpen, setGlobalVariablesOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [publishedShareUrl, setPublishedShareUrl] = useState('')

  const flowTitle = flow?.title
  const handlePublish = useCallback(
    async (note: string) => {
      if (!id) return false

      try {
        const nextTitle =
          title.trim() ||
          resolveLocalizedText(flowTitle, t('agent.unnamedAsset', '未命名资产'))
        const saved = await saveGraph(nextTitle, undefined, { release: true })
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

        onTitleSaved(nextTitle)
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
    },
    [deliveryToken, flowTitle, id, onTitleSaved, saveGraph, t, title],
  )

  const panels = flow ? (
    <>
      {versionsOpen && editorMode === 'agent' ? (
        <VersionEntry
          canvasId={id}
          hideModal={() => setVersionsOpen(false)}
          title={
            title ||
            resolveLocalizedText(
              flow.title,
              t('agent.unnamedAsset', '未命名资产'),
            )
          }
          embedded
          canvasCategory={flow.canvas_category}
          draft={buildDslData}
          isPublished={Boolean(flow.release)}
          lastPublishedAt={flow.last_publish_time || flow.release_time}
          publishLoading={saving || deliveryToken.isLoading}
          publishedShareUrl={publishedShareUrl}
          tokenReady={Boolean(deliveryToken.token)}
          onPublish={handlePublish}
          onOpenWebhook={() => {
            setVersionsOpen(false)
            setWebhookOpen(true)
          }}
          onOpenExplore={onExplore}
        />
      ) : null}

      {webhookOpen && editorMode === 'agent' ? (
        <WebhookSheet
          hideModal={setWebhookOpen}
          webhookUrl={webhookUrl}
          flow={flow}
        />
      ) : null}

      {globalVariablesOpen && editorMode === 'agent' ? (
        <GlobalVariableSheet hideModal={setGlobalVariablesOpen} />
      ) : null}

      {settingsOpen ? (
        <SettingDialog
          agentId={id}
          title={
            title ||
            resolveLocalizedText(
              flow.title,
              t('agent.unnamedAsset', '未命名资产'),
            )
          }
          description={resolveLocalizedText(flow.description, '')}
          hideModal={() => setSettingsOpen(false)}
          onSaved={onTitleSaved}
        />
      ) : null}
    </>
  ) : null

  return {
    panels,
    openVersions: () => setVersionsOpen(true),
    openWebhook: () => setWebhookOpen(true),
    openVariables: () => setGlobalVariablesOpen(true),
    openSettings: () => setSettingsOpen(true),
  }
}
