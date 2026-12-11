import { useShareStartup } from './use-share-startup'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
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
import {
  AgentRuntimeStatus,
  type RuntimeAttachment,
} from '../features/runtime-workbench/types'
import {
  buildRuntimeInputObject,
  formatRuntimeInputSummary,
} from '../features/runtime-workbench/utils'
import { AgentDialogueMode } from '../constant'
import { useRuntimeAwaitsInput } from '../features/runtime-workbench/runtime-transcript'
import { ShareComposer } from './share-composer'
import { downloadShareAttachment } from './download-attachment'
import { ShareMessageList } from './share-message-list'
import { ShareParameterDialog } from './share-parameter-dialog'
import { parseAgentShareAccess } from './access'
import { useSharedAgentRunner } from './use-shared-agent-runner'
import {
  buildShareInputsPayload,
  formatShareInputSummary,
  getShareInputEntries,
  isRequiredShareInput,
  type ShareFormValues,
} from './utils'
import type { BeginQuery } from '../types'
import type { AgentCanvasUploadResult } from '@/types/agent'

const isEmptyValue = (value: unknown) => {
  if (Array.isArray(value)) {
    return value.length === 0
  }
  return value === undefined || value === null || value === ''
}

const collectUploadedFiles = (values: ShareFormValues) =>
  Object.values(values).flatMap((value) =>
    Array.isArray(value) ? (value as AgentCanvasUploadResult[]) : [],
  )

export default function AgentSharePage() {
  const { t } = useTranslation()
  const [searchParams] = useSearchParams()
  const access = useMemo(
    () => parseAgentShareAccess(searchParams),
    [searchParams],
  )
  const shareQuery = useFetchExternalAgentInputs(
    access.agentId,
    access.betaToken,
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

  const runner = useSharedAgentRunner({
    agentId: access.agentId,
    betaToken: access.betaToken,
    release: access.release,
    userId: access.userId,
    buildInputs: (values) =>
      buildShareInputsPayload(shareQuery.data.inputs || {}, values),
  })
  const status = runnerStatusFromState(runner.isRunning, runner.lastError)
  const awaitsInput = useRuntimeAwaitsInput(runner.rows)
  const {
    formValues,
    setFormValues,
    formError,
    setFormError,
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
    title: shareQuery.data.title,
    isTaskMode,
    runner,
    startTaskMessage: t('agent.share.startTask', '启动任务'),
  })

  useRouteLocale(access.locale)

  useEffect(() => {
    if (!isTaskMode && shareQuery.data.prologue) {
      runner.appendAssistantMessage(shareQuery.data.prologue)
    }
  }, [isTaskMode, runner, shareQuery.data.prologue])

  const handleCopyLink = useCallback(async () => {
    try {
      await copyToClipboard(window.location.href)
      toast.success(t('agent.share.copied', 'Share 链接已复制'))
    } catch {
      toast.error(
        t('agent.share.copyFailed', '复制失败，请手动复制 Share 链接'),
      )
    }
  }, [t])

  const handleChange = useCallback(
    (key: string, value: unknown) => {
      setFormValues((previous) => ({
        ...previous,
        [key]: value as ShareFormValues[string],
      }))
      setFormError(undefined)
    },
    [setFormError, setFormValues],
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
      const uploaded = Array.isArray(result) ? result : [result]

      setMessageFiles((previous) => [...previous, ...uploaded])
      toast.success(t('common.upload', '上传'))
    },
    [access.agentId, t, uploadCanvasFile],
  )

  const validateInputs = useCallback(() => {
    const missing = inputEntries.find(({ key, field }) => {
      return isRequiredShareInput(field) && isEmptyValue(formValues[key])
    })

    if (missing) {
      setFormError(
        t('agent.share.requiredInput', '请填写必填输入：{{name}}', {
          name: missing.field.label || missing.key,
        }),
      )
      return false
    }

    return true
  }, [formValues, inputEntries, setFormError, t])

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
    if (!validateInputs()) {
      return
    }

    setParameterDialogOpen(false)
    setBeginReady(true)

    if (isTaskMode) {
      markAutomaticTaskStarted()
      await runner.submit({
        query: '',
        values: formValues,
        files: collectUploadedFiles(formValues),
        userMessage:
          formatShareInputSummary(formValues) ||
          t('agent.share.startTask', '启动任务'),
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
    validateInputs,
  ])

  const handleSubmitAwaitingInputs = useCallback(
    async (messageId: string, values: BeginQuery[]) => {
      runner.clearAwaitingInputs(messageId)
      await runner.submit({
        query: '',
        values: {},
        files: [],
        userMessage: formatRuntimeInputSummary(values),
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
    [access.agentId, access.betaToken, t],
  )

  const handleResetSession = useCallback(() => {
    runner.reset()
    setBeginReady(inputEntries.length === 0)
    resetAutomaticTask()
  }, [inputEntries.length, resetAutomaticTask, runner, setBeginReady])

  if (!access.agentId) {
    return (
      <ScopedTheme theme={access.theme}>
        <PageEmptyState
          scene={AppScene.WORKSPACE}
          title={t('agent.share.missingAssetTitle', '缺少分享资产 ID')}
          description={t(
            'agent.share.missingAssetDescription',
            '当前链接缺少 `shared_id` 参数。`id` 与 `agent_id` 只作为旧入口别名，生成链接会统一使用 `shared_id`。',
          )}
        />
      </ScopedTheme>
    )
  }

  if (!access.betaToken) {
    return (
      <ScopedTheme theme={access.theme}>
        <PageEmptyState
          scene={AppScene.WORKSPACE}
          title={t('agent.share.missingTokenTitle', '缺少分享访问令牌')}
          description={t(
            'agent.share.missingTokenDescription',
            'Share 公共运行必须通过 `auth` 参数传入 beta token，并由外部接口写入 `Authorization: Bearer <beta>`。',
          )}
        />
      </ScopedTheme>
    )
  }

  if (shareQuery.isLoading) {
    return (
      <ScopedTheme theme={access.theme}>
        <PageLoadingState
          scene={AppScene.WORKSPACE}
          title={t('agent.share.loadingTitle', '正在准备公共运行页')}
          description={t(
            'agent.share.loadingDescription',
            '正在读取 Agent 的 external inputs、发布模式和公共输入契约。',
          )}
        />
      </ScopedTheme>
    )
  }

  if (shareQuery.isError) {
    return (
      <ScopedTheme theme={access.theme}>
        <PageErrorState
          scene={AppScene.WORKSPACE}
          title={t('agent.share.loadFailedTitle', '分享信息加载失败')}
          description={t(
            'agent.share.loadFailedDescription',
            '请检查链接中的 `shared_id` 与 `auth` 是否匹配，并确认 beta token 仍有效。',
          )}
          onRetry={() => void shareQuery.refetch()}
          retryLabel={t('common.refresh', '刷新')}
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
              shareQuery.data.title ||
              t('agent.share.agentShare', 'Agent Share')
            }
            description={
              shareQuery.data.prologue ||
              t(
                'agent.share.pageDescription',
                '公共运行页只消费 shared_id 与 auth，不读取本地登录态。',
              )
            }
            actions={
              <>
                <Badge {...badgeLook(isTaskMode ? 'purple' : 'blue')}>
                  {isTaskMode
                    ? t('agent.share.task', 'Task')
                    : t('agent.share.conversation', 'Conversation')}
                </Badge>
                <Button variant="outline" onClick={() => void handleCopyLink()}>
                  <Copy className="mr-space-xs" />
                  {t('common.copy', '复制')}
                </Button>
                <Button
                  variant="outline"
                  onClick={handleResetSession}
                  disabled={runner.isRunning}
                >
                  <RotateCcw className="mr-space-xs" />
                  {t('agent.share.resetSession', '重置会话')}
                </Button>
              </>
            }
          />
        }
      >
        <div className="flex h-full min-h-0 bg-surface px-space-md sm:px-space-lg">
          <div className="mx-auto flex min-h-0 w-full max-w-4xl flex-col">
            {runner.lastError ? (
              <div className="mt-space-base w-full rounded-radius-md border border-danger-fg bg-sunken p-space-sm text-sm text-danger-fg">
                {runner.lastError}
              </div>
            ) : null}

            <div className="min-h-0 flex-1 overflow-auto">
              <ShareMessageList
                canvasId={access.agentId}
                rows={runner.rows}
                status={status}
                title={shareQuery.data.title}
                prologue={shareQuery.data.prologue}
                className="px-0 py-space-xl"
                onSubmitAwaitingInputs={handleSubmitAwaitingInputs}
                onXCardAction={runner.submitXCardAction}
                onDownloadAttachment={handleDownloadAttachment}
              />
            </div>

            {isTaskMode ? (
              <div className="shrink-0 border-t border-line-subtle bg-surface py-space-base">
                <div className="flex w-full flex-wrap items-center justify-between gap-space-sm rounded-radius-xl border border-line bg-sunken p-space-sm shadow-elevation-low">
                  <div className="flex items-center gap-space-sm text-sm text-fg-muted">
                    <Badge identity={7}>{t('agent.share.task')}</Badge>
                    {runner.isRunning
                      ? t('agent.share.taskRunning', '任务运行中')
                      : t(
                          'agent.share.taskModeHint',
                          '任务模式通过 Begin inputs 启动运行',
                        )}
                  </div>
                  <div className="flex flex-wrap gap-space-sm">
                    {inputEntries.length > 0 ? (
                      <Button
                        variant="outline"
                        onClick={() => setParameterDialogOpen(true)}
                        disabled={runner.isRunning || uploading}
                      >
                        {t('agent.share.parameters', '运行参数')}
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
              ? t('agent.share.taskParameters', '启动任务参数')
              : t('agent.share.conversationParameters', '会话参数')
          }
          description={
            isTaskMode
              ? t(
                  'agent.share.taskParametersDescription',
                  '填写 Begin inputs 后立即启动任务。',
                )
              : t(
                  'agent.share.conversationParametersDescription',
                  '填写 Begin inputs 后继续当前会话。',
                )
          }
          entries={inputEntries}
          values={formValues}
          error={formError}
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

function runnerStatusFromState(
  isRunning: boolean,
  lastError?: string,
): AgentRuntimeStatus {
  if (isRunning) {
    return AgentRuntimeStatus.RUNNING
  }

  if (lastError) {
    return AgentRuntimeStatus.ERROR
  }

  return AgentRuntimeStatus.IDLE
}
