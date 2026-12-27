import { useTranslation } from 'react-i18next'
import { useFormContext, useWatch } from 'react-hook-form'
import { StackedField } from '@/components/forms/stacked-field'
import { FormField } from '@/components/ui/form'
import { SegmentedControl } from '@/components/ui/segmented-control'
import type { useBuiltinParsers } from '@/hooks/use-builtin-parsers'
import { DocumentParserType } from '@/types/document-parser'
import { ParseTypeOptions } from '@/types/knowledge-form'
import type { KnowledgeBaseWithPipeline } from './knowledge-settings-form-values'
import { ChunkMethodForm } from './ChunkMethodForm'
import type { NaiveConfigurationProps } from './configuration/naive'
import { DefaultTemplates } from './default-templates'
import { ParserPicker } from './parser-picker'
import { PipelineSelect } from './PipelineSelect'

/** How documents are turned into chunks: by a method, or by a pipeline. */
export function ParsingForm({
  datasetId,
  tenantId,
  parsers,
  stored,
  saving,
  ...metadata
}: NaiveConfigurationProps & {
  datasetId: string
  tenantId: string
  /** The chunk methods this workspace offers. */
  parsers: ReturnType<typeof useBuiltinParsers>
  stored: KnowledgeBaseWithPipeline
  saving: boolean
}) {
  const { t } = useTranslation()
  const { control, setValue } = useFormContext()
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
              onValueChange={(value) => {
                // Cleared here and not in an effect, which would also clear the
                // pipeline of a base that has just been loaded.
                if (value === '1') {
                  setValue('pipeline_id', '')
                  setValue('pipeline_edits', undefined)
                }
                field.onChange(Number(value))
              }}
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
          <ParserPicker parsers={parsers} disabled={saving} />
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
          initialId={stored.pipeline_id ?? undefined}
          initialConfig={stored.parser_config}
          disabled={saving}
        />
      )}
    </>
  )
}
