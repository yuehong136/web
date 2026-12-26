import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { agentAPI } from '@/api/agent'
import { Badge, badgeLook } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { JsonViewer } from '../form/components/json-viewer'
import { copyToClipboard } from '@/lib/utils'
import { toast } from '@/lib/toast'
import { Check, Copy, Loader2, Play, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { adaptAgentWebhookTrace } from '../adapters'
import { WebhookTimeline } from './webhook-timeline'
import {
  buildWebhookCurlExample,
  webhookPreview,
  webhookRejected,
  buildWebhookTestRequest,
  getWebhookBeginConfig,
  summarizeWebhookResponse,
} from './utils'
import type { AgentFlow, AgentWebhookTraceSummary } from '@/types/agent'

enum WebhookTraceTab {
  Overview = 'overview',
  Timeline = 'timeline',
  Request = 'request',
}

interface WebhookSheetProps {
  hideModal?: (open: boolean) => void
  webhookUrl?: string
  flow?: AgentFlow
}

const wait = (ms: number) =>
  new Promise((resolve) => window.setTimeout(resolve, ms))

const mergeTrace = (
  previous: AgentWebhookTraceSummary | undefined,
  next: AgentWebhookTraceSummary,
): AgentWebhookTraceSummary => ({
  ...next,
  events: [...(previous?.events || []), ...next.events],
  firstInput: next.firstInput ?? previous?.firstInput,
  latestOutput: next.latestOutput ?? previous?.latestOutput,
})

export function WebhookSheet({
  hideModal,
  webhookUrl = '',
  flow,
}: WebhookSheetProps) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const [trace, setTrace] = useState<AgentWebhookTraceSummary>()
  const [responseSummary, setResponseSummary] = useState<unknown>()
  const [testing, setTesting] = useState(false)
  const [testError, setTestError] = useState<string>()
  const [refreshing, setRefreshing] = useState(false)
  const [refreshFailed, setRefreshFailed] = useState(false)
  const cancelledRef = useRef(false)

  useEffect(() => {
    return () => {
      cancelledRef.current = true
    }
  }, [])

  const flowId = flow?.id
  const config = useMemo(() => getWebhookBeginConfig(flow), [flow])
  const testUrl = useMemo(
    () =>
      flowId
        ? `${location.protocol}//${location.host}/api/v1/agents/${flowId}/webhook/test`
        : '',
    [flowId],
  )
  const testBuild = useMemo(
    () => buildWebhookTestRequest(flowId || '', config, t),
    [config, flowId, t],
  )
  const curlExample = useMemo(
    () =>
      buildWebhookCurlExample(
        testUrl || webhookUrl,
        webhookPreview(testBuild.request),
      ),
    [testBuild.request, testUrl, webhookUrl],
  )

  const status = testError
    ? 'error'
    : testing || trace?.status === 'running'
      ? 'running'
      : trace?.status === 'success'
        ? 'success'
        : trace?.status || 'idle'

  const handleCopyUrl = useCallback(async () => {
    try {
      await copyToClipboard(webhookUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error(t('agent.delivery.webhook.copyUrlFailed'))
    }
  }, [t, webhookUrl])

  const pollTrace = useCallback(
    async (baseline?: AgentWebhookTraceSummary) => {
      if (!flowId) {
        return
      }

      let currentTrace = baseline
      let nextSinceTs = baseline?.nextSinceTs
      let webhookId = baseline?.webhookId

      for (let index = 0; index < 20; index += 1) {
        if (cancelledRef.current) {
          return
        }

        const nextTrace = adaptAgentWebhookTrace(
          await agentAPI.fetchWebhookTrace(flowId, {
            since_ts: nextSinceTs,
            webhook_id: webhookId,
          }),
        )

        currentTrace = mergeTrace(currentTrace, nextTrace)
        setTrace(currentTrace)
        nextSinceTs = nextTrace.nextSinceTs || nextSinceTs
        webhookId = nextTrace.webhookId || webhookId

        if (nextTrace.finished || nextTrace.status === 'error') {
          return
        }

        await wait(2000)
      }
    },
    [flowId],
  )

  const handleTest = useCallback(async () => {
    if (!flowId) {
      return
    }

    cancelledRef.current = false
    setTesting(true)
    setRefreshFailed(false)
    setTestError(undefined)
    setResponseSummary(undefined)
    setTrace(undefined)

    try {
      const baseline = adaptAgentWebhookTrace(
        await agentAPI.fetchWebhookTrace(flowId),
      )
      setTrace(baseline)

      const response = await agentAPI.testWebhook(testBuild.request)
      if (!response.ok) {
        setTestError(
          `${t('agent.webhook.testFailed')} (HTTP ${response.status})`,
        )
        return
      }
      const bodyText = await response.text()
      if (webhookRejected(bodyText)) {
        setTestError(t('agent.webhookRejected'))
        return
      }
      setResponseSummary(summarizeWebhookResponse(response, bodyText))
      await pollTrace(baseline)
    } catch {
      setTestError(t('agent.webhook.testFailed'))
    } finally {
      setTesting(false)
    }
  }, [flowId, pollTrace, t, testBuild.request])

  const handleRefreshTrace = useCallback(async () => {
    if (!flowId) {
      return
    }
    setRefreshing(true)
    setRefreshFailed(false)
    try {
      const nextTrace = adaptAgentWebhookTrace(
        await agentAPI.fetchWebhookTrace(flowId),
      )
      setTrace(nextTrace)
    } catch {
      setRefreshFailed(true)
    } finally {
      setRefreshing(false)
    }
  }, [flowId])

  return (
    <Sheet open onOpenChange={hideModal} modal={false} disablePointerDismissal>
      <SheetContent
        showOverlay={false}
        className="top-(--editor-top) flex h-auto w-[min(720px,90vw)] flex-col"
      >
        <SheetHeader>
          <SheetTitle className="flex items-center gap-space-sm">
            {t('agent.delivery.webhook.title')}
            <Badge
              {...badgeLook(
                status === 'success'
                  ? 'success'
                  : status === 'error'
                    ? 'destructive'
                    : status === 'running'
                      ? 'warning'
                      : 'secondary',
              )}
            >
              {status}
            </Badge>
          </SheetTitle>
        </SheetHeader>

        <div className="flex-1 space-y-space-lg overflow-auto py-space-lg">
          <section className="space-y-space-sm">
            <p className="text-sm font-medium text-fg">
              {t('agent.delivery.webhook.url')}
            </p>
            <div className="flex gap-space-sm">
              <Input value={webhookUrl} readOnly className="flex-1 bg-sunken" />
              <Button
                variant="outline"
                size="icon"
                aria-label={`${t('common.copy')} ${t('agent.delivery.webhook.url')}`}
                onClick={handleCopyUrl}
                className="shrink-0"
              >
                {copied ? (
                  <Check className="size-4 text-success-fg" />
                ) : (
                  <Copy className="size-4" />
                )}
              </Button>
            </div>
            {testUrl ? (
              <p className="text-xs break-all text-fg-muted">
                {t('agent.delivery.webhook.testEndpoint', { url: testUrl })}
              </p>
            ) : null}
          </section>

          {testBuild.warnings.length ? (
            <div className="space-y-space-xs rounded-radius-md border border-line-subtle bg-sunken p-space-sm text-sm text-fg-muted">
              {testBuild.warnings.map((warning) => (
                <p key={warning}>{warning}</p>
              ))}
            </div>
          ) : null}

          {refreshFailed && (
            <p role="alert" className="text-sm text-danger-fg">
              {t('flow.webhookTraceLoadFailed')}
            </p>
          )}
          {testError ? (
            <div
              role="alert"
              className="rounded-radius-md border border-danger-line bg-danger-soft p-space-sm text-sm text-danger-fg"
            >
              {testError}
            </div>
          ) : null}

          <div className="flex flex-wrap gap-space-sm">
            <Button
              onClick={() => void handleTest()}
              disabled={testing || refreshing || !flowId}
            >
              {testing ? (
                <Loader2 className="mr-space-xs h-4 w-4 animate-spin" />
              ) : (
                <Play className="mr-space-xs h-4 w-4" />
              )}
              {testing
                ? t('agent.delivery.webhook.testing')
                : t('agent.delivery.webhook.trigger')}
            </Button>
            <Button
              variant="outline"
              onClick={() => void handleRefreshTrace()}
              disabled={testing || refreshing || !flowId}
            >
              <RefreshCw className="mr-space-xs h-4 w-4" />
              {t('agent.delivery.webhook.refreshTrace')}
            </Button>
          </div>

          <Tabs defaultValue={WebhookTraceTab.Overview}>
            <TabsList>
              <TabsTrigger value={WebhookTraceTab.Overview}>
                {t('agent.delivery.webhook.tabs.overview')}
              </TabsTrigger>
              <TabsTrigger value={WebhookTraceTab.Timeline}>
                {t('agent.delivery.webhook.tabs.timeline')}
              </TabsTrigger>
              <TabsTrigger value={WebhookTraceTab.Request}>
                {t('agent.delivery.webhook.tabs.request')}
              </TabsTrigger>
            </TabsList>
            <TabsContent
              value={WebhookTraceTab.Overview}
              className="space-y-space-md"
            >
              <div className="grid gap-space-md md:grid-cols-2">
                <div className="space-y-space-sm">
                  <p className="text-sm font-medium text-fg">
                    {t('agent.delivery.webhook.sections.input')}
                  </p>
                  <JsonViewer data={trace?.firstInput || {}} />
                </div>
                <div className="space-y-space-sm">
                  <p className="text-sm font-medium text-fg">
                    {t('agent.delivery.webhook.sections.output')}
                  </p>
                  <JsonViewer data={trace?.latestOutput || {}} />
                </div>
              </div>
              <div className="space-y-space-sm">
                <p className="text-sm font-medium text-fg">
                  {t('agent.delivery.webhook.sections.response')}
                </p>
                <JsonViewer data={responseSummary || {}} />
              </div>
            </TabsContent>
            <TabsContent value={WebhookTraceTab.Timeline}>
              <WebhookTimeline events={trace?.events || []} />
            </TabsContent>
            <TabsContent
              value={WebhookTraceTab.Request}
              className="space-y-space-md"
            >
              <div className="space-y-space-sm">
                <p className="text-sm font-medium text-fg">
                  {t('agent.delivery.webhook.sections.request')}
                </p>
                <JsonViewer data={webhookPreview(testBuild.request)} />
              </div>
              <div className="space-y-space-sm">
                <p className="text-sm font-medium text-fg">
                  {t('agent.delivery.webhook.sections.curl')}
                </p>
                <pre className="max-h-60 overflow-auto rounded-radius-md bg-sunken p-space-sm text-xs text-fg">
                  {curlExample}
                </pre>
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </SheetContent>
    </Sheet>
  )
}
