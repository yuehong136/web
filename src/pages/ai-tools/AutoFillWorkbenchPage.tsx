import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { WandSparkles } from 'lucide-react'
import { DetailTemplate } from '@/components/page-templates'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import FileUpload, { type ProcessedFile } from './ref/FileUpload'
import { AutoFillSteps, type AutoFillStep } from './auto-fill-steps'
import { FillSession } from './fill-session'
import { StepHeading } from './step-heading'

/**
 * Auto-fill: upload a .docx with placeholders, fill them (by hand or AI) next
 * to a live preview, then download. The title and step bar sit in the card
 * header; each step is one column without nested cards.
 */
const AutoFillWorkbenchPage: React.FC = () => {
  const { t } = useTranslation()
  const [currentStep, setCurrentStep] = useState<AutoFillStep>(1)
  const [uploadedFile, setUploadedFile] = useState<File | null>(null)
  const [processedData, setProcessedData] = useState<ProcessedFile | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  return (
    <DetailTemplate
      title={t('aiTools.autoFill.title')}
      leading={
        <EntityAvatar
          seed="ai-tools.auto-fill"
          icon={<WandSparkles aria-hidden="true" />}
          size="sm"
        />
      }
      actions={<AutoFillSteps current={currentStep} />}
      bodyScroll="none"
    >
      {currentStep !== 1 && processedData ? (
        <FillSession
          document={processedData}
          fileName={uploadedFile?.name}
          step={currentStep}
          onStepChange={setCurrentStep}
          onDone={() => setCurrentStep(3)}
          onReset={() => {
            setCurrentStep(1)
            setUploadedFile(null)
            setProcessedData(null)
          }}
          isLoading={isLoading}
          setIsLoading={setIsLoading}
        />
      ) : (
        <div className="scroll-area h-full overflow-auto">
          <div className="mx-auto max-w-2xl px-space-lg py-space-xl">
            <StepHeading
              title={t('aiTools.autoFill.upload.heading')}
              description={t('aiTools.autoFill.upload.description')}
            />
            <FileUpload
              onFileUploaded={setUploadedFile}
              onFileProcessed={(data) => {
                setProcessedData(data)
                setCurrentStep(2)
              }}
              isLoading={isLoading}
              setIsLoading={setIsLoading}
            />
          </div>
        </div>
      )}
    </DetailTemplate>
  )
}

export default AutoFillWorkbenchPage
