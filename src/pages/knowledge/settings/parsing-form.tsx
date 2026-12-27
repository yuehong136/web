import { useTranslation } from 'react-i18next'
import { useFormContext, useWatch } from 'react-hook-form'
import { StackedField } from '@/components/forms/stacked-field'
import { FormField } from '@/components/ui/form'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { DocumentParserType } from '@/types/document-parser'
import { ParseTypeOptions } from '@/types/knowledge-form'
import { ChunkMethodForm } from './ChunkMethodForm'
import type { NaiveConfigurationProps } from './configuration/naive'
import { DefaultTemplates } from './default-templates'
import { ParserPicker } from './parser-picker'
import { PipelineSelect } from './PipelineSelect'

/** How documents are turned into chunks: by a method, or by a pipeline. */
export function ParsingForm({
  datasetId,
  tenantId,
  saving,
  ...metadata
}: NaiveConfigurationProps & {
  datasetId: string
  tenantId: string
  saving: boolean
}) {
  const { t } = useTranslation()
  const { control } = useFormContext()
  const [parseType, parser] = useWatch({
    control,
    name: ['parseType', 'parser_id'],
  })
  const label = t('knowledge.settings.fields.parseType')

  return (
    <>
      <FormField
        control={control}
        name="parseType"
        render={({ field }) => (
          <StackedField label={label}>
            <SegmentedControl
              aria-label={label}
              value={String(field.value)}
              onValueChange={(value) => field.onChange(Number(value))}
              options={ParseTypeOptions.map(({ value }) => ({
                value: String(value),
                label: t(
                  `knowledge.settings.options.parseType.${
                    value === 1 ? 'builtin' : 'manual'
                  }`,
                ),
              }))}
            />
          </StackedField>
        )}
      />
      {parseType === 1 && (
        <>
          <ParserPicker />
          <ChunkMethodForm {...metadata} />
          {parser === DocumentParserType.Naive && (
            <DefaultTemplates datasetId={datasetId} />
          )}
        </>
      )}
      {parseType === 2 && (
        <PipelineSelect
          datasetId={datasetId}
          tenantId={tenantId}
          disabled={saving}
        />
      )}
    </>
  )
}
