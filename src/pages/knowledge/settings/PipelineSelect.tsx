import { useTranslation } from 'react-i18next'
import { useFormContext, useWatch } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { StackedField } from '@/components/forms/stacked-field'
import { DocumentPipelineSelector } from '@/components/knowledge/document-parser/selectors'
import { FormField } from '@/components/ui/form'
import { ROUTES } from '@/constants'
import { useDocumentParserActor } from '@/hooks/use-document-parser-actor'
import { PipelineParameters } from './PipelineParameters'

export function PipelineSelect({
  datasetId,
  tenantId,
  initialId,
  initialConfig,
  disabled = false,
}: {
  datasetId: string
  tenantId: string
  initialId?: string
  initialConfig?: Record<string, unknown>
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const form = useFormContext()
  const actor = useDocumentParserActor()
  const selected = useWatch({ control: form.control, name: 'pipeline_id' })
  return (
    <div className="space-y-space-sm">
      <FormField
        control={form.control}
        name="pipeline_id"
        render={({ field }) => (
          <StackedField
            label={t('knowledge.settings.fields.pipeline')}
            hint={t('knowledge.settings.fields.pipelineTooltip')}
          >
            <DocumentPipelineSelector
              value={field.value || ''}
              onChange={(id) => {
                if (id !== field.value)
                  form.setValue('pipeline_edits', undefined)
                field.onChange(id)
              }}
              datasetId={datasetId}
              tenantId={tenantId}
              actorKey={actor.key}
              disabled={disabled}
            />
          </StackedField>
        )}
      />
      <Link
        to={ROUTES.AGENTS}
        className="inline-flex items-center gap-space-2xs rounded-radius-sm text-sm text-accent-fg focus-ring hover:underline"
      >
        {t('knowledge.settings.fields.createFromScratch')}
        <ArrowUpRight aria-hidden="true" className="size-icon-sm" />
      </Link>
      {selected && (
        <PipelineParameters
          key={selected}
          datasetId={datasetId}
          tenantId={tenantId}
          pipelineId={selected}
          actorKey={actor.key}
          stored={initialId === selected ? initialConfig : undefined}
          disabled={disabled}
        />
      )}
    </div>
  )
}
