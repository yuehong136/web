import { useShareStartup } from './use-share-startup'
import { useCallback, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useFetchExternalAgentInputs } from '@/hooks/use-agent-share-inputs'
import { useUploadPublicCanvasFile } from '@/hooks/use-agent-upload'
import { useChatDraft } from '@/lib/chat/draft-store'
import { useTranscript } from '@/lib/chat/transcript-store'
import { toast } from '@/lib/toast'
import { IsolatedLocaleBoundary } from '@/locales/locale-boundary'
import { BOOTSTRAP_NAMESPACES } from '@/locales/locale-registry'
import { WidgetTheme } from './widget-theme'
import { useWidgetResponseSound } from './widget-sound'
import type { AgentCanvasUploadResult } from '@/types/agent'
import { AgentDialogueMode } from '../constant'
import {
  buildRuntimeInputObject,
  formatRuntimeInputSummary,
} from '../features/runtime-workbench/utils'
import {
  useRuntimeAwaitsInput,
  useSettledRuntimeRows,
} from '../features/runtime-workbench/runtime-transcript'
import {
  AgentRuntimeStatus,
  type RuntimeAttachment,
} from '../features/runtime-workbench/types'
import type { BeginQuery } from '../types'
import type { AgentShareAccess } from './access'
import { useShareVisit } from './use-share-visit'
import { downloadShareAttachment } from './download-attachment'
import { ShareComposer } from './share-composer'
import { ShareChatViewport } from './share-chat-viewport'
import { ShareMessageList } from './share-message-list'
import { ShareParameterDialog } from './share-parameter-dialog'
import { useSharedAgentRunner } from './use-shared-agent-runner'
import {
  WidgetLauncher,
  WidgetShell,
  WidgetStandalonePreview,
  useTransparentDocument,
} from './widget-shell'
import {
  buildShareInputsPayload,
  formatShareInputSummary,
  getShareInputEntries,
  type ShareFormValues,
} from './utils'

const collectUploadedFiles = (values: ShareFormValues) =>
  Object.values(values).flatMap((value) =>
    Array.isArray(value) ? (value as AgentCanvasUploadResult[]) : [],
  )

export default function AgentWidgetPage() {
  const { access, visit } = useShareVisit()
  const isStandalone = useIsStandaloneWidgetPreview()

  useTransparentDocument()

  return (
    <IsolatedLocaleBoundary
      locale={access.locale}
      namespaces={[
        ...BOOTSTRAP_NAMESPACES,
        'agent',
        'chat',
        'flow',
        'knowledge',
        'sources',
        'reference',
      ]}
    >
      <WidgetTheme
        key={visit}
        theme={access.theme}
        settings={access.widgetSettings}
      >
        {access.mode === 'master' && isStandalone ? (
          <WidgetStandalonePreview
            muted={access.widgetSettings.muteWidget}
            startOpen={access.widgetSettings.startOpen}
          >
            <WidgetChatWindow access={access} shellVariant="panel" />
          </WidgetStandalonePreview>
        ) : access.mode === 'master' ? (
          <WidgetLauncher
            muted={access.widgetSettings.muteWidget}
            startOpen={access.widgetSettings.startOpen}
          />
        ) : (
          <WidgetChatWindow access={access} />
        )}
      </WidgetTheme>
    </IsolatedLocaleBoundary>
  )
}

function useIsStandaloneWidgetPreview() {
  const [isStandalone] = useState(
    () => typeof window !== 'undefined' && window.self === window.top,
  )

  return isStandalone
}

function WidgetChatWindow({
  access,
  shellVariant = 'iframe',
}: {
  access: AgentShareAccess
  shellVariant?: 'iframe' | 'panel'
}) {
  const { t } = useTranslation()
  const shareQuery = useFetchExternalAgentInputs(
    access.agentId,
    access.betaToken,
    access.release,
  )
  const { uploadCanvasFile, isLoading: uploading } = useUploadPublicCanvasFile(
    access.betaToken,
  )
  const attachmentInputRef = useRef<HTMLInputElement | null>(null)

  const { draft, setText: setMessageValue } = useChatDraft()
  const [messageFiles, setMessageFiles] = useState<AgentCanvasUploadResult[]>(
    [],
  )

  const inputEntries = useMemo(
    () => getShareInputEntries(shareQuery.data.inputs),
    [shareQuery.data.inputs],
  )
  const isTaskMode = shareQuery.data.mode === AgentDialogueMode.Task
  const isWebhookMode = shareQuery.data.mode === AgentDialogueMode.Webhook
  const runner = useSharedAgentRunner({
    agentId: access.agentId,
    betaToken: access.betaToken,
    release: access.release,
    userId: access.userId,
    buildInputs: (values) =>
      buildShareInputsPayload(shareQuery.data.inputs || {}, values),
  })
  const awaitsInput = useRuntimeAwaitsInput(runner.rows)
  const endsWithAnswer = useTranscript(
    runner.rows,
    (state) => state.messages.at(-1)?.role === 'assistant',
  )
  useWidgetResponseSound(
    runner.isRunning,
    access.widgetSettings.muteWidget,
    endsWithAnswer && runner.status === AgentRuntimeStatus.SUCCESS,
  )
  const {
    formValues,
    setFormValues,
    parameterDialogOpen,
    setParameterDialogOpen,
    beginReady,
    setBeginReady,
    pendingMessage,
    setPendingMessage,
    markAutomaticTaskStarted,
  } = useShareStartup({
    access,
    inputs: shareQuery.data.inputs,
    inputCount: inputEntries.length,
    ready: shareQuery.ready,
    isTaskMode,
    isWebhookMode,
    runner,
    startTaskMessage: t('agent.share.startTask'),
  })

  const displayRows = useSettledRuntimeRows(runner.rows, !access.streaming)

  const submitConversation = useCallback(
    async (content: string) => {
      const trimmed = content.trim()
      if (!trimmed && messageFiles.length === 0) {
        return
      }

      const files = [...collectUploadedFiles(formValues), ...messageFiles]
      setMessageValue('')
      setMessageFiles([])
      await runner.submit({
        query: trimmed,
        values: formValues,
        files,
        userMessage: trimmed,
      })
    },
    [formValues, messageFiles, runner, setMessageValue],
  )

  const handleMessageFileUpload = useCallback(
    async (files: FileList) => {
      if (!access.agentId) {
        return
      }

      const result = await uploadCanvasFile({
        canvasId: access.agentId,
        file: Array.from(files),
      })
      if (result === null) return
      const uploaded = Array.isArray(result) ? result : [result]

      setMessageFiles((previous) => [...previous, ...uploaded])
    },
    [access.agentId, uploadCanvasFile],
  )

  const handleSendMessage = useCallback(
    async (content = draft.getState()) => {
      if (runner.isRunning || uploading) {
        return
      }

      if (inputEntries.length > 0 && !beginReady) {
        setPendingMessage(content)
        setParameterDialogOpen(true)
        return
      }

      await submitConversation(content)
    },
    [
      beginReady,
      draft,
      inputEntries.length,
      runner.isRunning,
      setParameterDialogOpen,
      setPendingMessage,
      submitConversation,
      uploading,
    ],
  )

  const handleParameterSubmit = useCallback(async () => {
    setParameterDialogOpen(false)
    setBeginReady(true)

    if (isTaskMode) {
      markAutomaticTaskStarted()
      await runner.submit({
        query: '',
        values: formValues,
        files: [],
        userMessage:
          formatShareInputSummary(formValues) || t('agent.share.startTask'),
      })
      return
    }

    if (pendingMessage !== null) {
      const nextMessage = pendingMessage
      setPendingMessage(null)
      await submitConversation(nextMessage)
    }
  }, [
    formValues,
    isTaskMode,
    markAutomaticTaskStarted,
    pendingMessage,
    runner,
    setBeginReady,
    setParameterDialogOpen,
    setPendingMessage,
    submitConversation,
    t,
  ])

  const handleSubmitAwaitingInputs = useCallback(
    async (messageId: string, values: BeginQuery[]) => {
      runner.clearAwaitingInputs(messageId)
      await runner.submit({
        query: '',
        values: {},
        files: [],
        userMessage: formatRuntimeInputSummary(values),
        answers: values,
        inputPayload: buildRuntimeInputObject(values),
      })
    },
    [runner],
  )

  const handleDownloadAttachment = useCallback(
    async (file: RuntimeAttachment) => {
      try {
        await downloadShareAttachment({
          file,
          agentId: access.agentId,
          sessionId: runner.sessionId,
          betaToken: access.betaToken,
          t,
        })
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : t('agent.share.attachmentDownloadFailed', '附件下载失败'),
        )
      }
    },
    [access.agentId, access.betaToken, runner.sessionId, t],
  )

  if (!access.agentId || !access.betaToken) {
    return (
      <WidgetShell
        title={t('agent.share.agentWidget')}
        variant={shellVariant}
        settings={access.widgetSettings}
      >
        <div className="p-space-lg text-sm text-danger-fg">
          {t('agent.share.widgetMissingAccess')}
        </div>
      </WidgetShell>
    )
  }

  return (
    <WidgetShell
      title={shareQuery.data.title || t('agent.share.agentShare')}
      avatar={
        access.visibleAvatar
          ? { src: shareQuery.data.avatar, seed: access.agentId }
          : undefined
      }
      variant={shellVariant}
      settings={access.widgetSettings}
    >
      <ShareChatViewport
        key={access.agentId}
        rows={displayRows}
        sessionId={runner.sessionId}
        running={runner.isRunning}
        widget
      >
        {shareQuery.isLoading ? (
          <div className="p-space-lg text-sm text-fg-muted">
            {t('agent.share.loadingTitle')}
          </div>
        ) : shareQuery.isError ? (
          <div className="space-y-space-base p-space-lg text-sm">
            <p role="alert" className="text-danger-fg">
              {t('agent.share.widgetLoadFailed')}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void shareQuery.refetch()}
            >
              {t('common.refresh')}
            </Button>
          </div>
        ) : isWebhookMode ? (
          <div className="p-space-lg">
            <div className="rounded-radius-md border border-line bg-sunken p-space-base text-sm text-fg-muted">
              {t('agent.share.webhookWidgetHint')}
            </div>
          </div>
        ) : (
          <ShareMessageList
            canvasId={access.agentId}
            sessionId={runner.sessionId}
            betaToken={access.betaToken}
            rows={displayRows}
            status={runner.status}
            className="px-space-base"
            title={shareQuery.data.title}
            prologue={shareQuery.data.prologue}
            compactText
            onSubmitAwaitingInputs={handleSubmitAwaitingInputs}
            onXCardAction={runner.submitXCardAction}
            onDownloadAttachment={handleDownloadAttachment}
          />
        )}
      </ShareChatViewport>

      {isWebhookMode ? null : isTaskMode ? (
        <div className="border-t border-line-subtle p-space-base">
          <div className="flex items-center justify-between gap-space-sm">
            <Badge identity={7}>{t('agent.share.task')}</Badge>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setParameterDialogOpen(true)}
              disabled={runner.isRunning || uploading}
            >
              {t('agent.share.parameters')}
            </Button>
          </div>
        </div>
      ) : (
        <ShareComposer
          draft={draft}
          files={messageFiles}
          isRunning={runner.isRunning}
          disabled={shareQuery.isLoading || shareQuery.isError || awaitsInput}
          uploading={uploading}
          hasParameters={inputEntries.length > 0}
          attachmentInputRef={attachmentInputRef}
          onChange={setMessageValue}
          onSubmit={(value) => {
            void handleSendMessage(value)
          }}
          onStop={runner.stop}
          onOpenParameters={() => setParameterDialogOpen(true)}
          onUploadFiles={(files) => {
            void handleMessageFileUpload(files)
          }}
        />
      )}

      <ShareParameterDialog
        open={parameterDialogOpen}
        title={
          isTaskMode
            ? t('agent.share.taskParameters')
            : t('agent.share.conversationParameters')
        }
        description={
          isTaskMode
            ? t('agent.share.taskParametersDescription')
            : t('agent.share.conversationParametersDescription')
        }
        entries={inputEntries}
        values={formValues}
        confirmLabel={
          isTaskMode
            ? t('agent.share.startTask')
            : pendingMessage !== null
              ? t('agent.share.send')
              : t('common.confirm')
        }
        theme={access.theme}
        disabled={runner.isRunning || uploading}
        onOpenChange={setParameterDialogOpen}
        onChange={(key, value) => {
          setFormValues((previous) => ({ ...previous, [key]: value }))
        }}
        onUpload={async (key, files) => {
          const result = await uploadCanvasFile({
            canvasId: access.agentId,
            file: Array.from(files),
          })
          if (result === null) return
          const uploaded = Array.isArray(result) ? result : [result]
          setFormValues((previous) => ({
            ...previous,
            [key]: uploaded,
          }))
        }}
        onSubmit={() => {
          void handleParameterSubmit()
        }}
      />
    </WidgetShell>
  )
}
