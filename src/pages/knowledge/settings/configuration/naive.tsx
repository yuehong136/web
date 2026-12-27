'use client'

import { useId } from 'react'
import { useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Checkbox } from '@/components/ui/checkbox'
import { FormField } from '@/components/ui/form'
import type { MetadataFieldDefinition } from '@/types/metadata'
import {
  LayoutRecognizeFormField,
  MinerUOptionsFormField,
  MaxTokenNumberFormField,
  DelimiterFormField,
  ChildrenDelimiterFormField,
  TocExtractionFormField,
  ImageTableContextWindowFormField,
  AutoMetadataFormField,
  OverlappedPercentFormField,
  AutoKeywordsFormField,
  AutoQuestionsFormField,
  ExcelToHtmlFormField,
  showEscapes,
} from '@/components/forms/KnowledgeFormFields'
import { AdvancedOptions } from '../advanced-options'
import { useEnhancements } from './enhancement'

export interface NaiveConfigurationProps {
  onMetadataSettingsClick?: () => void
  /** How many metadata fields are set up. */
  metadataCount?: number
}

export function NaiveConfiguration({
  onMetadataSettingsClick,
  metadataCount,
}: NaiveConfigurationProps) {
  const { t } = useTranslation()
  const label = (field: string) => t(`knowledge.settings.fields.${field}`)
  return (
    <div className="space-y-space-lg">
      <LayoutRecognizeFormField />
      <MinerUOptionsFormField />
      <MaxTokenNumberFormField />
      <DelimiterFormField />
      <AdvancedOptions
        options={[
          {
            name: 'parser_config.enable_children',
            label: label('childrenChunks'),
          },
          {
            name: 'parser_config.children_delimiter',
            label: label('childDelimiter'),
            when: 'parser_config.enable_children',
            show: (value) => showEscapes(String(value)),
          },
          {
            name: 'parser_config.overlapped_percent',
            label: label('overlappedPercent'),
            show: (value) => `${Math.round(Number(value) * 100)}%`,
          },
          {
            name: 'parser_config.image_table_context_window',
            label: label('imageTableContext'),
          },
          { name: 'parser_config.html4excel', label: label('html4excel') },
          {
            name: 'parser_config.toc_extraction',
            label: label('tocExtraction'),
          },
          {
            name: 'parser_config.enable_metadata',
            label: label('autoMetadata'),
          },
          {
            name: 'parser_config.built_in_metadata',
            label: label('builtInMetadata'),
            when: 'parser_config.enable_metadata',
          },
          ...useEnhancements(),
        ]}
      >
        <ChildrenDelimiterFormField />
        <OverlappedPercentFormField />
        <ImageTableContextWindowFormField />
        <ExcelToHtmlFormField />
        <TocExtractionFormField />
        <div className="space-y-space-md">
          <AutoMetadataFormField
            onSettingsClick={onMetadataSettingsClick}
            metadataCount={metadataCount}
          />
          <BuiltInMetadataFields />
        </div>
        <AutoKeywordsFormField />
        <AutoQuestionsFormField />
      </AdvancedOptions>
    </div>
  )
}

const builtIns = [
  {
    key: 'file_name',
    type: 'string',
    label: 'knowledge.documents.table.fileName',
  },
  {
    key: 'update_time',
    type: 'time',
    label: 'knowledge.settings.fields.parseTime',
  },
] as const

/** The same fields edit the dataset defaults and the current document draft. */
function BuiltInMetadataFields() {
  const { t } = useTranslation()
  const { control } = useFormContext<{
    parser_config: {
      enable_metadata: boolean
      built_in_metadata?: MetadataFieldDefinition[]
    }
  }>()
  const id = useId()
  const enabled = useWatch({ control, name: 'parser_config.enable_metadata' })
  if (!enabled) return null
  return (
    <FormField
      control={control}
      name="parser_config.built_in_metadata"
      render={({ field }) => {
        const fields = Array.isArray(field.value) ? field.value : []
        return (
          <fieldset
            className="min-w-0 space-y-space-sm rounded-radius-lg border border-line-subtle p-space-md"
            aria-describedby={id}
          >
            <legend className="px-space-xs text-sm font-medium text-fg">
              {t('knowledge.settings.fields.builtInMetadata')}
            </legend>
            <div className="flex flex-wrap gap-x-space-lg gap-y-space-sm">
              {builtIns.map(({ key, type, label }) => (
                <label
                  key={key}
                  htmlFor={id + key}
                  className="flex cursor-pointer items-center gap-space-xs text-sm text-fg"
                >
                  <Checkbox
                    id={id + key}
                    checked={fields.some((item) => item?.key === key)}
                    onCheckedChange={(selected) =>
                      field.onChange(
                        selected
                          ? [...fields, { key, type }]
                          : fields.filter((item) => item?.key !== key),
                      )
                    }
                  />
                  {t(label)}
                </label>
              ))}
            </div>
            <p id={id} className="text-xs leading-relaxed text-fg-muted">
              {t('knowledge.settings.fields.builtInMetadataHint')}
            </p>
          </fieldset>
        )
      }}
    />
  )
}
