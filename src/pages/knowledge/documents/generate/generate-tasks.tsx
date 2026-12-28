import { useTranslation } from 'react-i18next'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  GenerateTaskType,
  type GenerateTaskStatus,
  type TraceInfo,
} from '@/hooks/use-generate-task'
import { TaskItem } from './task-item'

export interface GenerateTasksProps {
  kbId: string
  disabled?: boolean
  graphStatus: GenerateTaskStatus
  raptorStatus: GenerateTaskStatus
  graphTrace: TraceInfo | null
  raptorTrace: TraceInfo | null
  isActionPending?: boolean
  onRun: (type: GenerateTaskType) => void
  onPause: (taskId: string, type: GenerateTaskType) => void
  onDelete: (type: GenerateTaskType) => void
}

/** Graph and RAPTOR generation with their status and controls. */
export function GenerateTasks({
  graphStatus,
  raptorStatus,
  graphTrace,
  raptorTrace,
  ...controls
}: GenerateTasksProps) {
  return (
    <div className="space-y-space-base">
      <TaskItem
        type={GenerateTaskType.Graph}
        status={graphStatus}
        traceData={graphTrace}
        {...controls}
      />
      <TaskItem
        type={GenerateTaskType.Raptor}
        status={raptorStatus}
        traceData={raptorTrace}
        {...controls}
      />
    </div>
  )
}

/** The same controls on a phone, opened from the page's action menu. */
export function GenerateSheet({
  open,
  onOpenChange,
  opener,
  onDelete,
  ...tasks
}: GenerateTasksProps & {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Gets focus back when the sheet closes. */
  opener: HTMLElement | null
}) {
  const { t } = useTranslation()
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        finalFocus={() => opener}
        className="max-h-[85dvh] overflow-y-auto rounded-t-radius-xl p-space-md"
        style={{
          paddingBottom: 'max(var(--space-md), env(safe-area-inset-bottom))',
        }}
      >
        <SheetHeader className="mb-space-base text-left">
          <SheetTitle>{t('knowledge.documents.generate.button')}</SheetTitle>
          <SheetDescription>
            {t('knowledge.documents.generate.tooltip')}
          </SheetDescription>
        </SheetHeader>
        <GenerateTasks
          {...tasks}
          onDelete={(type) => {
            onOpenChange(false)
            onDelete(type)
          }}
        />
      </SheetContent>
    </Sheet>
  )
}
