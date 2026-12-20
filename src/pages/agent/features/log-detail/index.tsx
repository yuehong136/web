import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { TraceFailures } from '../trace-workbench/components/trace-failures'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { formatRelativeTime } from '@/lib/utils'
import type { LogDetailSource } from './types'
import { TraceWorkbench } from '../trace-workbench'
import { InputsSummary } from './components/inputs-summary'
import { LatestOutput } from './components/latest-output'
import { LogDetailActions } from './components/log-detail-actions'
import { TraceTimeline } from './components/trace-timeline'
import { Transcript } from './components/transcript'
import { useLogDetail } from './hooks/use-log-detail'

export function LogDetail(props: LogDetailSource & { children?: ReactNode }) {
  const { t, i18n } = useTranslation()
  const {
    viewModel,
    liveTerminal,
    isLoading,
    isError,
    isTraceLoading,
    refetchTrace,
    refetchSession,
  } = useLogDetail(props)

  if (props.mode === 'session') {
    if (isLoading && !viewModel.sessionId) {
      return (
        <output className="block p-space-md text-sm text-fg-muted">
          {t('agent.logDetail.loading')}
        </output>
      )
    }
    if (isError) {
      return (
        <div className="space-y-space-sm p-space-md">
          <p role="alert" className="text-sm text-danger-fg">
            {t('agent.logDetail.loadFailed')}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refetchSession()}
          >
            {t('common.retry')}
          </Button>
        </div>
      )
    }
    const trace = (
      <TraceWorkbench
        key={viewModel.traceRun.runId}
        viewModel={viewModel.traceRun}
        isLoading={isLoading || isTraceLoading}
        onRefresh={() => {
          // A session may not yet have a stored reply. Only request a trace
          // when there is a server message to look up.
          if (viewModel.traceRun.messageId) void refetchTrace()
          else void refetchSession()
        }}
      />
    )
    if (!viewModel.transcript.length) return trace
    // Saved messages keep their own sources even after the trace expires.
    return (
      <Tabs
        key={JSON.stringify([props.canvasId, props.sessionId])}
        defaultValue={props.initialView ?? 'trace'}
        className="flex h-full min-h-0 min-w-0 flex-col"
      >
        <TabsList
          aria-label={t('agent.logDetail.defaultTitle')}
          className="shrink-0 px-space-md"
        >
          <TabsTrigger value="transcript">
            {t('agent.logDetail.sections.transcript')}
          </TabsTrigger>
          <TabsTrigger value="trace">{t('agent.trace.trace')}</TabsTrigger>
        </TabsList>
        <TabsContent
          value="transcript"
          className="mt-0 min-h-0 flex-1 overflow-auto py-space-md"
        >
          <Transcript messages={viewModel.transcript} />
        </TabsContent>
        <TabsContent value="trace" className="mt-0 min-h-0 flex-1">
          {trace}
        </TabsContent>
      </Tabs>
    )
  }

  // The editor owns the live timeline. A missing remote trace must never
  // hide that evidence, the local transcript, or the supplied inputs.
  const started = props.controller.summary.lastRunAt
  const { usage } = viewModel
  return (
    <>
      {liveTerminal && viewModel.status !== 'stopped' && (
        <TraceFailures
          key={viewModel.traceRun.runId}
          viewModel={viewModel.traceRun}
        />
      )}
      {props.children}
      {liveTerminal && (
        <section className="space-y-space-sm border-t border-line pt-space-md">
          <div className="flex flex-wrap items-center justify-between gap-space-sm">
            <h3 className="text-sm font-semibold text-fg">
              {t('agent.runtimePanel.progress.reviewRun')}
            </h3>
            {started && (
              <span className="text-xs text-fg-muted">
                {t('agent.runtimePanel.header.lastRunAt', {
                  time: formatRelativeTime(started),
                })}
              </span>
            )}
          </div>
          {usage && (
            <dl className="grid grid-cols-2 gap-space-sm text-sm">
              {[
                [t('agent.logDetail.fields.modelCalls'), usage.calls],
                [t('agent.logDetail.fields.totalTokens'), usage.total],
                [t('agent.logDetail.fields.inputTokens'), usage.split?.input],
                [t('agent.logDetail.fields.outputTokens'), usage.split?.output],
              ].map(([label, count]) =>
                typeof count === 'number' ? (
                  <div key={label} className="min-w-0 wrap-anywhere">
                    <dt className="text-xs text-fg-muted">{label}</dt>
                    <dd className="font-medium text-fg tabular-nums">
                      {count.toLocaleString(i18n.language)}
                    </dd>
                  </div>
                ) : null,
              )}
            </dl>
          )}
          {viewModel.sessionId && (
            <p
              className="truncate font-mono text-xs text-fg-subtle"
              title={viewModel.sessionId}
            >
              {viewModel.sessionId}
            </p>
          )}
          {isError && (
            <p role="alert" className="text-sm text-danger-fg">
              {t('agent.traceWorkbench.emptyState.queryError.title')}
            </p>
          )}
          <LogDetailActions
            viewModel={viewModel}
            onRefetchTrace={() => void refetchTrace()}
          />
          <div className="divide-y divide-line-subtle">
            {(
              [
                [
                  'inputs',
                  t('agent.logDetail.sections.inputs'),
                  <InputsSummary
                    inputs={viewModel.inputs}
                    files={viewModel.files}
                  />,
                ],
                [
                  'output',
                  t('agent.logDetail.sections.latestOutput'),
                  <LatestOutput output={viewModel.latestOutput} />,
                ],
                [
                  'messages',
                  t('agent.logDetail.sections.transcript'),
                  <Transcript messages={viewModel.transcript} />,
                ],
                [
                  'trace',
                  t('agent.trace.trace'),
                  <TraceTimeline
                    items={viewModel.traceItems}
                    unavailableReason={viewModel.traceUnavailableReason}
                  />,
                ],
              ] as const
            ).map(([id, title, content]) => (
              <details key={id} className="py-space-xs">
                <summary className="cursor-pointer rounded-radius-sm py-space-sm text-sm font-medium text-fg focus-ring">
                  {title}
                </summary>
                <div className="min-w-0 overflow-auto pb-space-sm">
                  {content}
                </div>
              </details>
            ))}
          </div>
        </section>
      )}
    </>
  )
}

export type { LogDetailSource, LogDetailViewModel } from './types'
