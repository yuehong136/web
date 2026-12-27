import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { dialogOpeners, focusFirst } from '@/components/ui/dialog-focus'
import { resolveLocalizedText } from '@/lib/agent'
import type { AgentFlow } from '@/types/agent'
import { onDemandPanel } from '../components/on-demand-panel'
import { renameDraft, savedGraph } from '../draft'
import { ShareEntry } from '../share/entry'
import { VersionEntry } from '../version-dialog/entry'
import { useAgentDeliveryToken } from './use-agent-delivery-token'
import { useBuildWebhookUrl } from './use-build-webhook-url'
import { usePublishAgent } from './use-publish-agent'
import type { EditorMode } from './use-runtime-panel'
import type { useSaveGraph } from './use-save-graph'

// Opened now and then; each loads at that moment.
const WebhookSheet = onDemandPanel(async () => ({
  default: (await import('../webhook-sheet')).WebhookSheet,
}))
const GlobalVariableSheet = onDemandPanel(async () => ({
  default: (await import('../global-variable-sheet')).GlobalVariableSheet,
}))
const SettingDialog = onDemandPanel(async () => ({
  default: (await import('../setting-dialog')).SettingDialog,
}))

type Panel =
  'publish' | 'history' | 'share' | 'webhook' | 'variables' | 'settings'

/** The dialogs and sheets both editors open from their header and menu. */
export function useEditorPanels({
  id,
  flow,
  mode,
  title: typedTitle,
  saving,
  buildDslData,
  onOpenExplore,
  onRestored,
  embedded = false,
}: {
  id: string
  flow?: AgentFlow
  mode: EditorMode
  title: string
  saving: boolean
  onOpenExplore: () => void
  /** After an earlier version was put back, or could not be. */
  onRestored?: (saved: boolean) => void
  /** In somebody else's page, which must not hand on links to the agent. */
  embedded?: boolean
} & Pick<ReturnType<typeof useSaveGraph>, 'buildDslData'>) {
  const { t } = useTranslation()
  const [panel, setPanel] = useState<Panel>()
  const agentMode = mode === 'agent'
  const title =
    typedTitle.trim() ||
    resolveLocalizedText(flow?.title, t('agent.unnamedAsset'))
  const token = useAgentDeliveryToken(!!flow?.id && agentMode && !embedded)
  const { publish, shareToken } = usePublishAgent({
    id,
    title,
    readToken: embedded ? undefined : token.readToken,
  })
  const webhookUrl = useBuildWebhookUrl()

  const openers = useRef<HTMLElement[]>([])
  const open = (next: Panel) => () => {
    if (!panel) openers.current = dialogOpeners()
    setPanel(next)
  }
  const openShare = () => {
    open('share')()
    // The token may have been removed or made somewhere else since.
    void token.refetch()
  }
  const close = () => {
    setPanel(undefined)
    // A panel opened from another one cannot return to the button in there.
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) focusFirst(openers.current)
    })
  }
  const publishedAt = flow?.last_publish_time || flow?.release_time

  const panels = flow && (
    <>
      {(panel === 'history' || (agentMode && panel === 'publish')) && (
        <VersionEntry
          canvasId={id}
          hideModal={close}
          title={title}
          initialTab={panel}
          embedded={embedded}
          ownerId={flow.user_id}
          canvasCategory={flow.canvas_category}
          pipeline={!agentMode}
          draft={buildDslData}
          isPublished={!!flow.release}
          lastPublishedAt={publishedAt}
          publishLoading={saving}
          publishedToken={shareToken}
          onPublish={publish}
          onRestored={onRestored}
          onOpenShare={embedded ? undefined : openShare}
          onOpenWebhook={open('webhook')}
          onOpenExplore={onOpenExplore}
        />
      )}
      {agentMode && !embedded && panel === 'share' && (
        <ShareEntry
          open
          onOpenChange={(next) => !next && close()}
          agentId={id}
          ownerId={flow.user_id}
          title={title}
          avatar={flow.avatar}
          betaToken={token.token}
          tokenName={token.name}
          tokenLoading={token.isPending}
          tokenError={token.isError}
          onRefreshToken={() => token.refetch({ throwOnError: true })}
          released={!!flow.release}
          lastPublishedAt={publishedAt}
          onOpenPublish={open('publish')}
          globals={flow.dsl.globals}
        />
      )}
      {agentMode && panel === 'webhook' && (
        <WebhookSheet hideModal={close} webhookUrl={webhookUrl} flow={flow} />
      )}
      {agentMode && panel === 'variables' && (
        <GlobalVariableSheet hideModal={close} />
      )}
      {panel === 'settings' && (
        <SettingDialog
          agentId={id}
          title={title}
          description={resolveLocalizedText(flow.description, '')}
          hideModal={close}
          onSaved={(next) => {
            // By now another agent can be open, with a name of its own.
            if (savedGraph.current?.id === id) renameDraft(next, next)
          }}
        />
      )}
    </>
  )

  return {
    panels,
    openPublish: open('publish'),
    openHistory: open('history'),
    openShare,
    openWebhook: open('webhook'),
    openVariables: open('variables'),
    openSettings: open('settings'),
  }
}
