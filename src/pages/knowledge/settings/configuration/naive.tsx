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
} from '@/components/forms/KnowledgeFormFields'
import {
  ConfigurationFormContainer,
  MainContainer,
} from '../configuration-form-container'

interface NaiveConfigurationProps {
  /** 点击自动元数据设置按钮的回调 */
  onMetadataSettingsClick?: () => void
  /** 已配置的元数据数量 */
  metadataCount?: number
}

export function NaiveConfiguration({
  onMetadataSettingsClick,
  metadataCount,
}: NaiveConfigurationProps = {}) {
  return (
    <MainContainer>
      {/* 第一组：基础分块配置 - 与 RAGFlow 保持一致 */}
      <ConfigurationFormContainer>
        <LayoutRecognizeFormField />
        <MinerUOptionsFormField />
        <MaxTokenNumberFormField initialValue={512} max={2048} />
        <DelimiterFormField />
        <ChildrenDelimiterFormField />
      </ConfigurationFormContainer>

      {/* 第二组：增强配置 */}
      <ConfigurationFormContainer>
        <TocExtractionFormField />
        <ImageTableContextWindowFormField />
        <AutoMetadataFormField
          onSettingsClick={onMetadataSettingsClick}
          metadataCount={metadataCount}
        />
        <BuiltInMetadataFields />
        <OverlappedPercentFormField />
        <AutoKeywordsFormField />
        <AutoQuestionsFormField />
        <ExcelToHtmlFormField />
      </ConfigurationFormContainer>
    </MainContainer>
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
