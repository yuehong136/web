'use client'

import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { useLanguageOptions } from '@/hooks/use-language-options'
import { useFormContext } from 'react-hook-form'
import { LockKeyhole, SlidersHorizontal, UsersRound } from 'lucide-react'
import { DelimiterPreview } from './delimiter-preview'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import {
  SelectWithSearch,
  type SelectOptionGroup,
} from '@/components/ui/select-with-search'
import { MineruParseMethodOptions } from '@/lib/knowledge/parser-options'
import { PermissionOptions } from '@/types/knowledge-form'
import { SliderInputFormField } from './SliderInputFormField'
import {
  mineruLanguageOptions,
  useDocumentParserFields,
} from './parser-field-scope'
import { FieldHelp, StackedField, SwitchField } from './stacked-field'

export { EmbeddingModelFormField } from './embedding-model-form-field'
export { LayoutRecognizeFormField } from './layout-recognize-form-field'

/** A number of a settings column: slider, field and help, with its copy. */
export function NumberField({
  copy,
  details = true,
  compact = false,
  ...props
}: Omit<
  ComponentProps<typeof SliderInputFormField>,
  'label' | 'help' | 'layout' | 'tooltip'
> & {
  /** Where the copy is, without the ending: name, `Hint` and `Tooltip`. */
  copy: string
  /** Whether there is more to say than the hint. */
  details?: boolean
  compact?: boolean
}) {
  const { t } = useTranslation()
  const label = t(`knowledge.settings.${copy}`)
  return (
    <SliderInputFormField
      layout={compact ? 'compact' : 'stacked'}
      label={label}
      help={
        <FieldHelp
          label={label}
          hint={t(`knowledge.settings.${copy}Hint`)}
          details={details ? t(`knowledge.settings.${copy}Tooltip`) : undefined}
        />
      }
      {...props}
    />
  )
}

/** Shows a line break as `\n`, the way it is typed. */
export const showEscapes = (value: string | undefined) =>
  (value ?? '')
    .replace(/\n/g, '\\n')
    .replace(/\t/g, '\\t')
    .replace(/\r/g, '\\r')

const readEscapes = (text: string) =>
  text.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\r/g, '\r')

function DelimiterField({ name, copy }: { name: string; copy: string }) {
  const { t } = useTranslation()
  const { control } = useFormContext()
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <div className="min-w-0 space-y-space-xs">
          <StackedField
            required
            label={t(`knowledge.settings.fields.${copy}`)}
            hint={t(`knowledge.settings.fields.${copy}Hint`)}
            details={t(`knowledge.settings.fields.${copy}Tooltip`)}
          >
            <Input
              ref={field.ref}
              aria-required
              onBlur={field.onBlur}
              value={showEscapes(field.value)}
              onChange={(event) =>
                field.onChange(readEscapes(event.target.value))
              }
              placeholder="\n" // i18n-ignore: an escape sequence, not text
              spellCheck={false}
              className="font-mono"
            />
          </StackedField>
          <DelimiterPreview value={field.value} />
        </div>
      )}
    />
  )
}

export function MaxTokenNumberFormField({
  initialValue = 512,
  max = 2048,
}: {
  initialValue?: number
  max?: number
}) {
  return (
    <NumberField
      name="parser_config.chunk_token_num"
      copy="fields.maxToken"
      min={1}
      max={max}
      defaultValue={initialValue}
    />
  )
}

export const DelimiterFormField = () => (
  <DelimiterField name="parser_config.delimiter" copy="delimiter" />
)

export const AutoKeywordsFormField = () => (
  <NumberField
    compact
    name="parser_config.auto_keywords"
    copy="fields.autoKeywords"
    max={30}
  />
)

export const AutoQuestionsFormField = () => (
  <NumberField
    compact
    name="parser_config.auto_questions"
    copy="fields.autoQuestions"
    max={10}
  />
)

export const ImageTableContextWindowFormField = () => (
  <NumberField
    name="parser_config.image_table_context_window"
    copy="fields.imageTableContext"
    max={256}
  />
)

export const PageRankFormField = () => (
  <NumberField name="pagerank" copy="fields.pageRank" />
)

export const OverlappedPercentFormField = () => (
  <NumberField
    name="parser_config.overlapped_percent"
    copy="fields.overlappedPercent"
    max={0.3}
    step={0.01}
    percentage
  />
)

export function ExcelToHtmlFormField() {
  const { t } = useTranslation()
  return (
    <SwitchField
      name="parser_config.html4excel"
      label={t('knowledge.settings.fields.html4excel')}
      hint={t('knowledge.settings.fields.html4excelHint')}
    />
  )
}

export function TocExtractionFormField() {
  const { t } = useTranslation()
  return (
    <SwitchField
      name="parser_config.toc_extraction"
      label={t('knowledge.settings.fields.tocExtraction')}
      hint={t('knowledge.settings.fields.tocExtractionHint')}
      details={t('knowledge.settings.fields.tocExtractionTooltip')}
    />
  )
}

export function PermissionFormField({
  readOnly = false,
}: {
  readOnly?: boolean
}) {
  const { t } = useTranslation()
  const { control } = useFormContext()
  const label = t('knowledge.settings.fields.permission')
  return (
    <FormField
      control={control}
      name="permission"
      render={({ field }) => (
        <StackedField
          label={label}
          hint={t('knowledge.settings.fields.permissionHint')}
        >
          {readOnly ? (
            <output
              aria-label={label}
              className="inline-flex items-center gap-space-xs text-sm text-fg"
            >
              {field.value === 'team' ? (
                <UsersRound className="size-icon-sm" aria-hidden="true" />
              ) : (
                <LockKeyhole className="size-icon-sm" aria-hidden="true" />
              )}
              {t(`knowledge.settings.options.permission.${field.value}`)}
            </output>
          ) : (
            <SegmentedControl
              aria-label={label}
              value={field.value}
              onValueChange={field.onChange}
              options={PermissionOptions.map(({ value }) => ({
                value,
                label: t(`knowledge.settings.options.permission.${value}`),
              }))}
            />
          )}
        </StackedField>
      )}
    />
  )
}

/** Options of the MinerU parser, while it is the one chosen for PDFs. */
export function MinerUOptionsFormField() {
  const { t } = useTranslation()
  const form = useFormContext()
  const documentScope = useDocumentParserFields()
  const languageOptions = useLanguageOptions(
    mineruLanguageOptions(documentScope),
    form.watch('parser_config.mineru_lang'),
  )
  const layoutRecognize = form.watch('parser_config.layout_recognize')
  if (!layoutRecognize?.toLowerCase().includes('mineru')) return null

  const parseMethods: SelectOptionGroup[] = MineruParseMethodOptions.map(
    ({ label, value }) => ({ label, value }),
  )
  const copy = 'knowledge.settings.fields.mineru'
  return (
    <fieldset
      aria-label={t(`${copy}Options`)}
      className="min-w-0 space-y-space-md border-l-2 border-line-focus pl-space-md"
    >
      <FormField
        control={form.control}
        name="parser_config.mineru_parse_method"
        render={({ field }) => (
          <StackedField
            label={t(`${copy}ParseMethod`)}
            hint={t(`${copy}ParseMethodHint`)}
          >
            <SelectWithSearch
              value={field.value || 'auto'}
              onChange={field.onChange}
              options={parseMethods}
              placeholder={t(`${copy}ParseMethodPlaceholder`)}
            />
          </StackedField>
        )}
      />
      <FormField
        control={form.control}
        name="parser_config.mineru_lang"
        render={({ field }) => (
          <StackedField label={t(`${copy}Language`)}>
            <SelectWithSearch
              value={field.value || 'English'}
              onChange={field.onChange}
              options={languageOptions}
              placeholder={t(`${copy}LanguagePlaceholder`)}
            />
          </StackedField>
        )}
      />
      <SwitchField
        name="parser_config.mineru_formula_enable"
        label={t(`${copy}Formula`)}
        hint={t(`${copy}FormulaHint`)}
        fallback
      />
      <SwitchField
        name="parser_config.mineru_table_enable"
        label={t(`${copy}Table`)}
        fallback
      />
    </fieldset>
  )
}

/** Fills in metadata while parsing; its fields are set up in a dialog. */
export function AutoMetadataFormField({
  metadataCount = 0,
  onSettingsClick,
}: {
  metadataCount?: number
  onSettingsClick?: () => void
}) {
  const { t } = useTranslation()
  return (
    <SwitchField
      name="parser_config.enable_metadata"
      label={t('knowledge.settings.fields.autoMetadata')}
      hint={t('knowledge.settings.fields.autoMetadataHint')}
      action={
        onSettingsClick && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onSettingsClick}
          >
            <SlidersHorizontal aria-hidden="true" />
            {t('knowledge.settings.fields.settings')}
            {metadataCount > 0 && (
              <span className="text-xs text-fg-subtle">({metadataCount})</span>
            )}
          </Button>
        )
      }
    />
  )
}

/** Small chunks to match with, inside the large ones that are returned. */
export function ChildrenDelimiterFormField() {
  const { t } = useTranslation()
  const form = useFormContext()
  return (
    <div className="space-y-space-md">
      <SwitchField
        name="parser_config.enable_children"
        label={t('knowledge.settings.fields.childrenChunks')}
        hint={t('knowledge.settings.fields.childrenChunksHint')}
        details={t('knowledge.settings.fields.childrenChunksTooltip')}
        onChange={(checked) => {
          if (checked && !form.getValues('parser_config.children_delimiter'))
            form.setValue('parser_config.children_delimiter', '\n')
        }}
      />
      {form.watch('parser_config.enable_children') && (
        <DelimiterField
          name="parser_config.children_delimiter"
          copy="childDelimiter"
        />
      )}
    </div>
  )
}
