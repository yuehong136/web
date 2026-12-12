import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { TraceDebugActions } from './components/trace-debug-actions'
import { TraceEmptyState } from './components/trace-empty-state'
import { TraceErrorPanel } from './components/trace-error-panel'
import { TraceHeader } from './components/trace-header'
import { TraceInsightPanel } from './components/trace-insight-panel'
import { TraceIoPanel } from './components/trace-io-panel'
import { TraceRawPanel } from './components/trace-raw-panel'
import { TraceSpanDetail } from './components/trace-span-detail'
import { TraceSpanTree } from './components/trace-span-tree'
import { TraceSummaryStrip } from './components/trace-summary-strip'
import { useTraceWorkbench } from './hooks/use-trace-workbench'
import type { TraceWorkbenchProps } from './types'

export function TraceWorkbench({
  viewModel,
  isLoading,
  className,
  onRefresh,
}: TraceWorkbenchProps) {
  const { t } = useTranslation()
  const state = useTraceWorkbench(viewModel)
  const isEmpty = state.flatSpans.length === 0
  const emptyReason = isLoading ? 'loading' : viewModel.unavailableReason

  return (
    <div
      className={cn(
        '@container/trace flex h-full min-h-0 min-w-0 flex-col overflow-auto bg-canvas',
        className,
      )}
    >
      <TraceHeader
        viewModel={viewModel}
        isLoading={isLoading}
        onRefresh={onRefresh}
      />
      <TraceSummaryStrip summary={viewModel.summary} />

      {isEmpty ? (
        <TraceEmptyState reason={emptyReason} />
      ) : (
        <div className="grid shrink-0 grid-cols-1 items-start @min-[48rem]/trace:min-h-0 @min-[48rem]/trace:flex-1 @min-[48rem]/trace:grid-cols-[minmax(320px,34fr)_minmax(0,66fr)] @min-[48rem]/trace:items-stretch">
          <aside className="min-h-0 min-w-0 overflow-auto border-b border-line bg-surface @min-[48rem]/trace:border-r @min-[48rem]/trace:border-b-0">
            <TraceSpanTree
              spans={viewModel.spans}
              selectedSpanId={state.selectedSpanId}
              totalDuration={viewModel.summary.totalDuration}
              onSelect={state.selectSpan}
            />
          </aside>

          <div className="@container/details min-h-0 min-w-0 overflow-auto bg-canvas">
            <TraceSpanDetail span={state.selectedSpan} />
            <Tabs defaultValue="payload" className="min-h-0">
              <div className="px-space-lg pt-space-base">
                <TabsList
                  aria-label={t('agent.trace.trace')}
                  className="w-full justify-start gap-space-xs overflow-x-auto @min-[23rem]/details:gap-space-sm @min-[32rem]/details:gap-space-md"
                >
                  <TabsTrigger value="payload">
                    {t('agent.traceWorkbench.tabs.payload')}
                  </TabsTrigger>
                  <TabsTrigger value="context">
                    {t('agent.traceWorkbench.tabs.context')}
                  </TabsTrigger>
                  <TabsTrigger value="output">
                    {t('agent.traceWorkbench.tabs.output')}
                  </TabsTrigger>
                  <TabsTrigger value="raw">
                    {t('agent.traceWorkbench.tabs.raw')}
                  </TabsTrigger>
                  <TabsTrigger value="errors">
                    {t('agent.traceWorkbench.tabs.errors')}
                  </TabsTrigger>
                </TabsList>
              </div>
              <TabsContent value="payload" className="mt-0">
                <TraceIoPanel span={state.selectedSpan} mode="input" />
              </TabsContent>
              <TabsContent value="context" className="mt-0">
                <TraceInsightPanel span={state.selectedSpan} />
              </TabsContent>
              <TabsContent value="output" className="mt-0">
                <TraceIoPanel span={state.selectedSpan} mode="output" />
              </TabsContent>
              <TabsContent value="raw" className="mt-0">
                <TraceRawPanel
                  viewModel={viewModel}
                  span={state.selectedSpan}
                />
              </TabsContent>
              <TabsContent value="errors" className="mt-0">
                <TraceErrorPanel
                  viewModel={viewModel}
                  span={state.selectedSpan}
                />
              </TabsContent>
            </Tabs>
            <TraceDebugActions
              viewModel={viewModel}
              selectedSpanId={state.selectedSpanId}
            />
          </div>
        </div>
      )}
    </div>
  )
}

export type { TraceWorkbenchProps } from './types'
