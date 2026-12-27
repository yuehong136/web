import { useShareStartup } from './use-share-startup'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { WorkspacePageTemplate } from '@/components/page-templates'
import {
  AppScene,
  PageEmptyState,
  PageErrorState,
  PageHeader,
  PageLoadingState,
} from '@/components/patterns'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { Badge, badgeLook } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useFetchExternalAgentInputs } from '@/hooks/use-agent-share-inputs'
import { useUploadPublicCanvasFile } from '@/hooks/use-agent-upload'
import { useChatDraft } from '@/lib/chat/draft-store'
import { toast } from '@/lib/toast'
import { copyToClipboard } from '@/lib/utils'
import { useRouteLocale } from '@/locales/use-route-locale'
import { ScopedTheme } from '@/themes'
import { Copy, RotateCcw } from 'lucide-react'
import type { RuntimeAttachment } from '../features/runtime-workbench/types'
import {
  buildRuntimeInputObject,
  formatRuntimeInputSummary,
} from '../features/runtime-workbench/utils'
import { AgentDialogueMode } from '../constant'
import { useRuntimeAwaitsInput } from '../features/runtime-workbench/runtime-transcript'
import { ShareComposer } from './share-composer'
import { ShareChatViewport } from './share-chat-viewport'
import { downloadShareAttachment } from './download-attachment'
import { ShareMessageList } from './share-message-list'
import { ShareParameterDialog } from './share-parameter-dialog'
import type { AgentShareAccess } from './access'
import { useShareVisit } from './use-share-visit'
import { useSharedAgentRunner } from './use-shared-agent-runner'
import {
  buildShareInputsPayload,
  formatShareInputSummary,
  getShareInputEntries,
  type ShareFormValues,
} from './utils'
import type { BeginQuery } from '../types'
import type { AgentCanvasUploadResult } from '@/types/agent'

/** The states without a chat paint their theme themselves. */
const statePage = 'h-dvh bg-surface'

const collectUploadedFiles = (values: ShareFormValues) =>
  Object.values(values).flatMap((value) =>
    Array.isArray(value) ? (value as AgentCanvasUploadResult[]) : [],
  )

export default function AgentSharePage() {
  const { access, visit } = useShareVisit()
  return <SharedSession key={visit} access={access} />
}

function SharedSession({ access }: { access: AgentShareAccess }) {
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
  const localeReady = useRouteLocale(access.locale)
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
    resetAutomaticTask,
  } = useShareStartup({
    access,
    inputs: shareQuery.data.inputs,
    inputCount: inputEntries.length,
    ready: shareQuery.ready && localeReady,
    isTaskMode,
    isWebhookMode,
    runner,
    startTaskMessage: t('agent.share.startTask'),
  })

  useEffect(() => {
    if (!isTaskMode && !isWebhookMode && shareQuery.data.prologue) {
      runner.appendAssistantMessage(shareQuery.data.prologue)
    }
  }, [isTaskMode, isWebhookMode, runner, shareQuery.data.prologue])

  const handleCopyLink = useCallback(async () => {
    try {
      await copyToClipboard(window.location.href)
      toast.success(t('agent.share.copied'))
    } catch {
      toast.error(t('agent.share.copyFailed'))
    }
  }, [t])

  const handleChange = useCallback(
    (key: string, value: unknown) => {
      setFormValues((previous) => ({
        ...previous,
        [key]: value as ShareFormValues[string],
      }))
    },
    [setFormValues],
  )

  const handleUpload = useCallback(
    async (key: string, files: FileList) => {
      if (!access.agentId) {
        return
      }

      const result = await uploadCanvasFile({
        canvasId: access.agentId,
        file: Array.from(files),
      })
      if (result === null) return
      const uploaded = Array.isArray(result) ? result : [result]

      setFormValues((previous) => {
        const current = Array.isArray(previous[key])
          ? (previous[key] as AgentCanvasUploadResult[])
          : []

        return {
          ...previous,
          [key]: [...current, ...uploaded],
        }
      })
      toast.success(t('common.upload', '上传'))
    },
    [access.agentId, setFormValues, t, uploadCanvasFile],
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
      toast.success(t('common.upload', '上传'))
    },
    [access.agentId, t, uploadCanvasFile],
  )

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

  const handleSendMessage = useCallback(
    async (content: string) => {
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
        files: collectUploadedFiles(formValues),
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

  const handleResetSession = useCallback(() => {
    runner.reset()
    setBeginReady(inputEntries.length === 0)
    resetAutomaticTask()
  }, [inputEntries.length, resetAutomaticTask, runner, setBeginReady])

  if (!access.agentId) {
    return (
      <ScopedTheme theme={access.theme} className={statePage}>
        <PageEmptyState
          scene={AppScene.WORKSPACE}
          title={t('agent.share.missingAssetTitle')}
          description={t('agent.share.missingAssetDescription')}
        />
      </ScopedTheme>
    )
  }

  if (!access.betaToken) {
    return (
      <ScopedTheme theme={access.theme} className={statePage}>
        <PageEmptyState
          scene={AppScene.WORKSPACE}
          title={t('agent.share.missingTokenTitle')}
          description={t('agent.share.missingTokenDescription')}
        />
      </ScopedTheme>
    )
  }

  if (shareQuery.isLoading || !localeReady) {
    return (
      <ScopedTheme theme={access.theme} className={statePage}>
        <PageLoadingState
          scene={AppScene.WORKSPACE}
          title={t('agent.share.loadingTitle')}
          description={t('agent.share.loadingDescription')}
        />
      </ScopedTheme>
    )
  }

  if (shareQuery.isError) {
    return (
      <ScopedTheme theme={access.theme} className={statePage}>
        <PageErrorState
          scene={AppScene.WORKSPACE}
          title={t('agent.share.loadFailedTitle')}
          description={t('agent.share.loadFailedDescription')}
          onRetry={() => void shareQuery.refetch()}
          retryLabel={t('common.refresh', '刷新')}
        />
      </ScopedTheme>
    )
  }

  if (isWebhookMode) {
    return (
      <ScopedTheme theme={access.theme} className={statePage}>
        <PageEmptyState
          scene={AppScene.WORKSPACE}
          title={shareQuery.data.title || t('agent.share.agentShare')}
          description={t('agent.share.webhookWidgetHint')}
        />
      </ScopedTheme>
    )
  }

  return (
    <ScopedTheme theme={access.theme}>
      <WorkspacePageTemplate
        header={
          <PageHeader
            align="center"
            compact
            wrapActions
            titleSize="md"
            className="shrink-0 px-space-md sm:px-space-lg [&>div]:gap-y-space-sm"
            leading={
              access.visibleAvatar ? (
                <EntityAvatar
                  name={shareQuery.data.title}
                  src={shareQuery.data.avatar}
                  seed={access.agentId}
                  badge="agent"
                  size="lg"
                />
              ) : undefined
            }
            title={
              <span className="block truncate" title={shareQuery.data.title}>
                {shareQuery.data.title || t('agent.share.agentShare')}
              </span>
            }
            description={
              <span className="line-clamp-2 wrap-anywhere">
                <Badge
                  className="me-space-sm"
                  {...badgeLook(isTaskMode ? 'purple' : 'blue')}
                >
                  {isTaskMode
                    ? t('agent.share.task')
                    : t('agent.share.conversation')}
                </Badge>
                {shareQuery.data.prologue || t('agent.share.pageDescription')}
              </span>
            }
            phoneTitle={shareQuery.data.title || t('agent.share.agentShare')}
            actions={[
              {
                key: 'copy',
                label: t('agent.share.copyLink'),
                icon: <Copy aria-hidden />,
                size: 'sm',
                variant: 'outline',
                onSelect: () => void handleCopyLink(),
              },
              {
                key: 'reset',
                label: t('agent.share.resetSession'),
                icon: <RotateCcw aria-hidden />,
                size: 'sm',
                variant: 'outline',
                disabled: runner.isRunning,
                onSelect: handleResetSession,
              },
            ]}
          />
        }
      >
        <div className="flex h-full min-h-0 bg-surface px-space-md sm:px-space-lg">
          <div className="mx-auto flex min-h-0 w-full max-w-4xl min-w-0 flex-col">
            <ShareChatViewport
              key={access.agentId}
              rows={runner.rows}
              sessionId={runner.sessionId}
              running={runner.isRunning}
            >
              <ShareMessageList
                canvasId={access.agentId}
                sessionId={runner.sessionId}
                betaToken={access.betaToken}
                rows={runner.rows}
                status={runner.status}
                title={shareQuery.data.title}
                prologue={shareQuery.data.prologue}
                className="px-0 py-space-xl"
                onSubmitAwaitingInputs={handleSubmitAwaitingInputs}
                onXCardAction={runner.submitXCardAction}
                onDownloadAttachment={handleDownloadAttachment}
              />
            </ShareChatViewport>

            {isTaskMode ? (
              <div className="shrink-0 border-t border-line-subtle bg-surface py-space-base">
                <div className="flex w-full flex-wrap items-center justify-between gap-space-sm rounded-radius-xl border border-line bg-sunken p-space-sm shadow-elevation-low">
                  <div className="flex items-center gap-space-sm text-sm text-fg-muted">
                    <Badge identity={7}>{t('agent.share.task')}</Badge>
                    {runner.isRunning
                      ? t('agent.share.taskRunning')
                      : t('agent.share.taskModeHint')}
                  </div>
                  <div className="flex flex-wrap gap-space-sm">
                    {inputEntries.length > 0 ? (
                      <Button
                        variant="outline"
                        onClick={() => setParameterDialogOpen(true)}
                        disabled={runner.isRunning || uploading}
                      >
                        {t('agent.share.parameters')}
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : (
              <ShareComposer
                draft={draft}
                files={messageFiles}
                isRunning={runner.isRunning}
                disabled={awaitsInput}
                uploading={uploading}
                hasParameters={inputEntries.length > 0}
                attachmentInputRef={attachmentInputRef}
                layout="inline"
                className="shrink-0 border-t border-line-subtle bg-surface py-space-base"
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
          </div>
        </div>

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
          onChange={handleChange}
          onUpload={handleUpload}
          onSubmit={() => {
            void handleParameterSubmit()
          }}
        />
      </WorkspacePageTemplate>
    </ScopedTheme>
  )
}
