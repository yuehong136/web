import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FileOutput, NotebookText, Play, Square } from 'lucide-react'
import { SectionCard } from '@/components/patterns'
import { DataflowTimeline } from './components/dataflow-timeline'
import { PipelineHeader } from './components/pipeline-header'
import { PipelineOutputPanel } from './components/pipeline-output-panel'
import { PipelineRunPanel } from './components/pipeline-run-panel'
import {
  PipelineRuntimeStatus,
  PipelineWorkbenchView,
  type PipelineWorkbenchProps,
} from './types'

export type {
  PipelineRuntimeController,
  PipelineWorkbenchProps,
  PipelineWorkbenchSummary,
} from './types'
export { PipelineRuntimeStatus, PipelineWorkbenchView } from './types'

export function PipelineWorkbench({
  open,
  view,
  controller,
  width,
  onOpenChange,
  onViewChange,
}: PipelineWorkbenchProps) {
  const { t } = useTranslation()
  const summary = {
    ...controller.summary,
    currentView: view,
  }

  const timelineNotice =
    view === PipelineWorkbenchView.LOG && !controller.hasLogs
      ? controller.lastError
      : undefined
  const stopActive =
    controller.status === PipelineRuntimeStatus.RUNNING ||
    controller.status === PipelineRuntimeStatus.PREPARING

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      modal={false}
      disablePointerDismissal
    >
      <SheetContent
        showOverlay={false}
        showCloseButton={false}
        className="flex h-auto w-full max-w-full flex-col gap-0 overflow-hidden p-0 transition-[width] sm:w-md sm:max-w-full"
        style={width ? { width } : undefined}
      >
        <SheetTitle className="sr-only">
          {t('agent.pipelineRun.header.title')}
        </SheetTitle>
        <SheetDescription className="sr-only">
          {t('agent.pipelineRun.workbench.description')}
        </SheetDescription>

        <PipelineHeader
          canvasId={controller.canvasId}
          summary={
            timelineNotice ||
            (view === PipelineWorkbenchView.RUN &&
              controller.status === PipelineRuntimeStatus.ERROR)
              ? { ...summary, lastError: undefined }
              : summary
          }
          onClose={() => onOpenChange(false)}
          disabled={stopActive || controller.cancelling}
          onReset={() => {
            controller.handleReset()
            onViewChange(PipelineWorkbenchView.RUN)
          }}
        />

        <Tabs
          value={view}
          onValueChange={(nextView) =>
            onViewChange(nextView as PipelineWorkbenchView)
          }
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="border-b border-line px-space-md py-space-sm">
            <div className="flex flex-wrap items-center justify-between gap-space-sm">
              <TabsList className="min-w-0 flex-1 justify-start gap-space-sm overflow-x-auto sm:gap-space-md">
                <TabsTrigger value={PipelineWorkbenchView.RUN}>
                  <Play className="mr-space-xs size-4" />
                  {t('agent.pipelineRun.workbench.tabs.run')}
                </TabsTrigger>
                <TabsTrigger
                  value={PipelineWorkbenchView.LOG}
                  disabled={!controller.lastTaskId && !controller.hasLogs}
                >
                  <NotebookText className="mr-space-xs size-4" />
                  {t('agent.pipelineRun.workbench.tabs.log')}
                </TabsTrigger>
                <TabsTrigger
                  value={PipelineWorkbenchView.OUTPUT}
                  disabled={!controller.outputAvailable}
                >
                  <FileOutput className="mr-space-xs size-4" />
                  {t('agent.pipelineRun.workbench.tabs.output')}
                </TabsTrigger>
              </TabsList>

              {stopActive ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={controller.handleCancel}
                  disabled={controller.cancelling}
                >
                  <Square className="mr-space-xs size-4" />
                  {controller.cancelling
                    ? t('agent.pipelineRun.workbench.cancelling')
                    : t('agent.pipelineRun.workbench.stop')}
                </Button>
              ) : null}
            </div>
          </div>

          <TabsContent
            value={PipelineWorkbenchView.RUN}
            forceMount
            className="mt-0 min-h-0 flex-1 overflow-auto"
          >
            <PipelineRunPanel controller={controller} />
          </TabsContent>

          <TabsContent
            value={PipelineWorkbenchView.LOG}
            className="mt-0 min-h-0 flex-1 overflow-auto"
          >
            <div className="p-space-md">
              <SectionCard
                title={t('agent.pipelineRun.workbench.timelineTitle')}
                actions={
                  controller.status === PipelineRuntimeStatus.INTERRUPTED ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={controller.refreshing}
                      onClick={controller.handleRefresh}
                    >
                      {t('agent.pipelineRun.workbench.refresh')}
                    </Button>
                  ) : undefined
                }
                padding="default"
              >
                {timelineNotice ? (
                  <output className="block text-sm text-fg-muted">
                    {timelineNotice}
                  </output>
                ) : (
                  <DataflowTimeline
                    trace={controller.trace}
                    loading={controller.loading}
                  />
                )}
              </SectionCard>
            </div>
          </TabsContent>

          <TabsContent
            value={PipelineWorkbenchView.OUTPUT}
            className="mt-0 min-h-0 flex-1 overflow-auto"
          >
            <PipelineOutputPanel controller={controller} />
          </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  )
}
