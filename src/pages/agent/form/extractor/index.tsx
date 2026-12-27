import { PromptEditor } from '@/components/prompt-editor'
import { Input } from '@/components/ui/input'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from '@/components/ui/form'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { initialExtractorValues } from '../../constant'
import { useBuildNodeOutputOptions } from '../../hooks/use-build-options'
import { useFormValues } from '../../hooks/use-form-values'
import { useWatchFormChange } from '../../hooks/use-watch-form-change'
import type { INextOperatorForm } from '../../types'
import { FormWrapper, Output, buildOutputList } from '../components'
import { LLMSelectField } from '../components/llm-select-field'
import { TagSource } from './tag-source'
import { LlmSetting } from '../components/llm-setting'
import {
  extractorFieldName,
  getExtractorPromptPreset,
  normalizeExtractorFormForStore,
  maxAutoTags,
} from './utils'

const extractorSchema = z.object({
  llm_id: z.string().optional(),
  temperature: z.number().optional(),
  top_p: z.number().optional(),
  presence_penalty: z.number().optional(),
  frequency_penalty: z.number().optional(),
  max_tokens: z.number().optional(),
  auto_keywords: z.number().int().nonnegative(),
  auto_questions: z.number().int().nonnegative(),
  auto_tags: z.number().int().nonnegative(),
  tag_file_id: z.string(),
  field_name: z.string().optional(),
  sys_prompt: z.string().optional(),
  prompts: z.string().optional(),
  outputs: z.record(z.string(), z.any()).optional(),
})

const noCustomField = '__no_custom_field__'
type ExtractorFormValues = z.input<typeof extractorSchema>

export function ExtractorForm({ node }: INextOperatorForm) {
  const { t } = useTranslation()
  const extractorFieldOptions = {
    [extractorFieldName.Summary]: t('flow.summary'),
    [extractorFieldName.Keywords]: t('flow.keywords'),
    [extractorFieldName.Questions]: t('flow.questions'),
    [extractorFieldName.Metadata]: t('flow.metadata'),
    [extractorFieldName.Toc]: t('flow.toc'),
  }
  const promptOptions = useBuildNodeOutputOptions(node?.id)
  const values = normalizeExtractorFormForStore(
    useFormValues(initialExtractorValues, node),
  )
  const [pendingFieldName, setPendingFieldName] = useState<string | null>(null)

  const form = useForm<
    ExtractorFormValues,
    unknown,
    z.output<typeof extractorSchema>
  >({
    resolver: zodResolver(extractorSchema),
    defaultValues: values as ExtractorFormValues,
  })

  useWatchFormChange(node?.id, form)
  const [destination, keywords, questions, tags, source] = useWatch({
    control: form.control,
    name: [
      'field_name',
      'auto_keywords',
      'auto_questions',
      'auto_tags',
      'tag_file_id',
    ],
  })
  const autoEnabled =
    keywords > 0 || questions > 0 || (tags > 0 && !!source.trim())

  const outputs = useMemo(
    () => buildOutputList(form.getValues('outputs')),
    [form],
  )

  const applyFieldPreset = (fieldName: string) => {
    const preset = getExtractorPromptPreset(fieldName)
    form.setValue('field_name', fieldName, { shouldDirty: true })
    form.setValue('sys_prompt', preset.sys_prompt, { shouldDirty: true })
    form.setValue('prompts', preset.prompts, { shouldDirty: true })
  }

  const handleFieldNameChange = (fieldName: string) => {
    const currentFieldName = form.getValues('field_name')
    const currentPreset = getExtractorPromptPreset(currentFieldName)
    const isCustomized =
      form.getValues('sys_prompt') !== currentPreset.sys_prompt ||
      form.getValues('prompts') !== currentPreset.prompts

    if (isCustomized) {
      setPendingFieldName(fieldName)
      return
    }

    applyFieldPreset(fieldName)
  }

  return (
    <Form {...form}>
      <FormWrapper>
        <div className="grid grid-cols-2 gap-space-md">
          {(['auto_keywords', 'auto_questions', 'auto_tags'] as const).map(
            (key) => (
              <FormField
                key={key}
                control={form.control}
                name={key}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      {key === 'auto_keywords'
                        ? t('flow.extractorKeywordCount')
                        : key === 'auto_questions'
                          ? t('flow.extractorQuestionCount')
                          : t('flow.extractorTagCount')}
                    </FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        min={0}
                        step={1}
                        max={key === 'auto_tags' ? maxAutoTags : undefined}
                        onChange={(event) => {
                          const count = event.currentTarget.valueAsNumber
                          if (event.currentTarget.value === '')
                            field.onChange(0)
                          else if (
                            Number.isSafeInteger(count) &&
                            count >= 0 &&
                            (key !== 'auto_tags' || count <= maxAutoTags)
                          )
                            field.onChange(count)
                        }}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
            ),
          )}
        </div>
        <p className="text-xs text-fg-muted">{t('flow.extractorAutoHint')}</p>
        <FormField
          control={form.control}
          name="tag_file_id"
          render={({ field }) => (
            <TagSource value={field.value} onChange={field.onChange} />
          )}
        />

        <FormField
          control={form.control}
          name="field_name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('flow.fieldName', 'Field Name')}</FormLabel>
              <FormControl>
                <Select
                  value={field.value || noCustomField}
                  onValueChange={(value) =>
                    handleFieldNameChange(value === noCustomField ? '' : value)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={noCustomField}>
                      {t('flow.extractorNoCustomField')}
                    </SelectItem>
                    {Object.entries(extractorFieldOptions).map(
                      ([option, label]) => (
                        <SelectItem key={option} value={option}>
                          {label}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              </FormControl>
            </FormItem>
          )}
        />

        {destination ? (
          <LlmSetting />
        ) : autoEnabled ? (
          <LLMSelectField type="chat" />
        ) : (
          <p className="text-sm text-fg-muted">
            {t('flow.extractorPassThrough')}
          </p>
        )}

        {destination && destination !== extractorFieldName.Toc && (
          <FormField
            control={form.control}
            name="sys_prompt"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('flow.systemPrompt', 'System Prompt')}</FormLabel>
                <FormControl>
                  <PromptEditor
                    value={field.value ?? ''}
                    onChange={field.onChange}
                    options={promptOptions}
                  />
                </FormControl>
              </FormItem>
            )}
          />
        )}

        {destination && (
          <FormField
            control={form.control}
            name="prompts"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {destination === extractorFieldName.Toc
                    ? t('flow.tocDataSource', 'TOC Data Source')
                    : t('flow.userPrompt', 'User Prompt')}
                </FormLabel>
                <FormControl>
                  <PromptEditor
                    value={field.value ?? ''}
                    onChange={field.onChange}
                    options={promptOptions}
                  />
                </FormControl>
              </FormItem>
            )}
          />
        )}

        <Output list={outputs} />
      </FormWrapper>

      <ConfirmDialog
        open={pendingFieldName !== null}
        onOpenChange={(open) => {
          if (!open) setPendingFieldName(null)
        }}
        title={t('flow.switchPrompt', 'Switch prompt preset')}
        description={t(
          'flow.switchPromptMessage',
          'Changing the field will replace the current prompt preset.',
        )}
        cancelLabel={t('common.cancel', 'Cancel')}
        confirmLabel={t('common.confirm', 'Confirm')}
        onConfirm={() => {
          if (pendingFieldName !== null) {
            applyFieldPreset(pendingFieldName)
          }
          setPendingFieldName(null)
        }}
      />
    </Form>
  )
}
