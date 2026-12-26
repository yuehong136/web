import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useWorkbenchViewport } from '@/components/layout/use-workbench-viewport'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@/components/ui/resizable'
import { useLeaveGuard } from '@/hooks/use-leave-guard'
import type { ProcessedFile } from './ref/FileUpload'
import DataInput from './ref/DataInput'
import ResultDownload from './ref/ResultDownload'
import { FilledDocxPreview } from './ref/filled-docx-preview'
import { useFillForm } from './ref/use-fill-form'
import { useFillSettings } from './ref/use-fill-settings'
import { StepHeading } from './step-heading'

interface FillSessionProps {
  document: ProcessedFile
  fileName: string | undefined
  step: 2 | 3
  onStepChange: (step: 1 | 2) => void
  onDone: () => void
  onReset: () => void
  isLoading: boolean
  setIsLoading: (loading: boolean) => void
}

/** Filling one uploaded document; its values last until another one is taken. */
export function FillSession({
  document,
  fileName,
  step,
  onStepChange,
  onDone,
  onReset,
  isLoading,
  setIsLoading,
}: FillSessionProps) {
  const { t } = useTranslation()
  const { desktop } = useWorkbenchViewport()
  const form = useFillForm(document.placeholders)
  const settings = useFillSettings()
  const [activeField, setActiveField] = useState<string | null>(null)
  const [filledFile, setFilledFile] = useState<string | null>(null)
  // Taking another document drops the values just as leaving the page does.
  const unsaved = step === 2 && form.filledCount > 0
  const leaving = useLeaveGuard(unsaved)
  const [goingBack, setGoingBack] = useState(false)

  if (step === 3 && filledFile)
    return (
      <div className="scroll-area h-full overflow-auto">
        <div className="mx-auto max-w-2xl px-space-lg py-space-xl">
          <ResultDownload
            fileData={filledFile}
            onReset={onReset}
            originalFileName={fileName || 'document.docx'}
            onBackToFill={() => onStepChange(2)}
          />
        </div>
      </div>
    )

  return (
    <>
      <ResizablePanelGroup
        orientation={desktop ? 'horizontal' : 'vertical'}
        className="h-full"
      >
        <ResizablePanel defaultSize={desktop ? '50%' : '60%'} minSize="30%">
          <div className="scroll-area h-full overflow-auto px-space-lg py-space-lg">
            <div className="mx-auto max-w-2xl">
              <StepHeading
                title={t('aiTools.autoFill.fill.heading')}
                description={t('aiTools.autoFill.fill.description')}
              />
              <DataInput
                form={form}
                settings={settings}
                processedFile={document.file}
                originalFileName={fileName}
                activeField={activeField}
                onActiveFieldChange={setActiveField}
                onDataFilled={(file) => {
                  setFilledFile(file)
                  onDone()
                }}
                onBackToUpload={() =>
                  unsaved ? setGoingBack(true) : onStepChange(1)
                }
                isLoading={isLoading}
                setIsLoading={setIsLoading}
              />
            </div>
          </div>
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel defaultSize={desktop ? '50%' : '40%'} minSize="30%">
          <FilledDocxPreview
            fileData={document.file || null}
            values={form.values}
            activeField={activeField}
            className={desktop ? 'border-l border-line-subtle' : undefined}
          />
        </ResizablePanel>
      </ResizablePanelGroup>
      <ConfirmDialog
        open={goingBack || leaving.held}
        onOpenChange={(open) => {
          if (open) return
          setGoingBack(false)
          leaving.stay()
        }}
        title={t('aiTools.autoFill.leave.title')}
        description={t('aiTools.autoFill.leave.description')}
        cancelLabel={t('aiTools.autoFill.leave.keep')}
        confirmLabel={t('aiTools.autoFill.leave.confirm')}
        variant="destructive"
        onConfirm={leaving.held ? leaving.leave : () => onStepChange(1)}
      />
    </>
  )
}
