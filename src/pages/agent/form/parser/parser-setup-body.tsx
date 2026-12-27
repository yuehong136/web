import { isPdfOcrProvider } from './ocr-model'
import { FormControl, FormField, FormItem } from '@/components/ui/form'
import { MultiSelectWithSearch } from '@/components/ui/multi-select-with-search'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { useLLMGroupedOptionsByTypes } from '@/hooks/use-llm-request'
import { cn } from '@/lib/utils'
import { useEffect, useMemo } from 'react'
import { isPdfModelId } from './pdf-pages'
import { useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import {
  getParserControlClassName,
  getParserFileTypeLabel,
  getParserOutputFormatLabel,
  getParserParseMethodLabel,
  getParserPreprocessLabel,
  parserAddableFileTypeOptions,
  parserPdfBuiltInParseMethodOptions,
  emailFieldOptions,
} from './constants'
import { ParserSetupAdvancedFields } from './parser-setup-advanced-fields'
import { ParserFieldLabel, ParserSelectField } from './parser-form-fields'
import {
  buildFlatOptions,
  buildModelOptions,
  ensureCurrentOption,
} from './parser-form-field.utils'
import type { ParserFormValues } from './schema'
import {
  ParserFileType,
  ParserParseMethod,
  getDefaultParserSetup,
  isParserMethodEqual,
  isParserMethodFromProvider,
  normalizeParserPreprocess,
  parserPreprocessOptionsMap,
  parserVisibleOutputFormatsMap,
  parserVisibleParseMethodsMap,
  supportsParserMediaFlattening,
} from './utils'

type ParserSetupBodyProps = {
  index: number
  allFileFormats: string[]
}

function ParserBodySection({
  title,
  subtle = false,
  children,
}: {
  title: string
  subtle?: boolean
  children: React.ReactNode
}) {
  return (
    <section
      className={cn(
        'space-y-space-xl',
        subtle && 'rounded-radius-xl bg-sunken p-space-xl',
      )}
    >
      <div className="text-base font-semibold text-fg-muted">{title}</div>
      {children}
    </section>
  )
}

export function ParserSetupBody({
  index,
  allFileFormats,
}: ParserSetupBodyProps) {
  const { t } = useTranslation()
  const form = useFormContext<ParserFormValues>()
  const setup = useWatch({
    control: form.control,
    name: `setups.${index}`,
  })
  const imageModels = useLLMGroupedOptionsByTypes(['image2text'], {
    valueMode: 'nameWithProvider',
  })
  const speechModels = useLLMGroupedOptionsByTypes(['speech2text'], {
    valueMode: 'nameWithProvider',
  })
  const ocrModels = useLLMGroupedOptionsByTypes(['ocr'], {
    valueMode: 'nameWithProvider',
  })

  const imageModelOptions = imageModels.options,
    speechModelOptions = speechModels.options,
    ocrModelOptions = ocrModels.options
  const isImageModelLoading = imageModels.isLoading,
    isSpeechModelLoading = speechModels.isLoading,
    isOCRModelLoading = ocrModels.isLoading
  const modelState = {
    loading: isImageModelLoading || isSpeechModelLoading || isOCRModelLoading,
    error: imageModels.isError || speechModels.isError || ocrModels.isError,
    onRetry: imageModels.refetch,
    knownOptions: [
      ...imageModels.knownOptions,
      ...speechModels.knownOptions,
      ...ocrModels.knownOptions,
    ],
  }

  const fileFormat = setup?.fileFormat
  // Imported templates use DeepDOC, while the picker uses deepdoc. Keep the
  // persisted value untouched unless the user chooses a different parser.
  const parseMethod =
    fileFormat === ParserFileType.PDF
      ? (parserPdfBuiltInParseMethodOptions.find((option) =>
          isParserMethodEqual(setup?.parse_method, option.value),
        )?.value ?? setup?.parse_method)
      : setup?.parse_method
  const controlClassName = getParserControlClassName()
  const controlTriggerClassName = cn(
    'h-12 rounded-radius-xl border-line bg-surface px-space-base py-space-sm text-base',
    controlClassName,
  )
  const defaultSetup = getDefaultParserSetup(fileFormat || '')
  const currentFileType = allFileFormats[index]
  const currentOutputFormat = setup?.output_format
  const currentLLMId = setup?.llm_id

  const selectedFileTypeOptions = useMemo(
    () =>
      parserAddableFileTypeOptions
        .filter(
          (value) =>
            value === currentFileType || !allFileFormats.includes(value),
        )
        .map((value) => ({
          label: getParserFileTypeLabel(t, value),
          value,
        })),
    [allFileFormats, currentFileType, t],
  )

  const preprocessOptions = useMemo(
    () =>
      (
        parserPreprocessOptionsMap[
          fileFormat as keyof typeof parserPreprocessOptionsMap
        ] || []
      ).map((value) => ({
        label: getParserPreprocessLabel(t, value),
        value,
      })),
    [fileFormat, t],
  )

  const outputOptions = useMemo(
    () =>
      ensureCurrentOption(
        buildFlatOptions(
          parserVisibleOutputFormatsMap[
            fileFormat as keyof typeof parserVisibleOutputFormatsMap
          ] || [],
          getParserOutputFormatLabel,
        ),
        currentOutputFormat,
        getParserOutputFormatLabel(currentOutputFormat || ''),
      ),
    [currentOutputFormat, fileFormat],
  )

  const pdfOCRModelOptions = useMemo(
    () =>
      buildModelOptions(
        ocrModelOptions.filter((group) => isPdfOcrProvider(group.providerName)),
      ),
    [ocrModelOptions],
  )

  // Only enabled OCR registrations may supply the provider-specific form.
  const selectedOcr = (method?: string) =>
    pdfOCRModelOptions.find((group) =>
      group.options.some((item) => item.value === method),
    )?.providerName
  const pdfProvider =
    fileFormat === ParserFileType.PDF && isPdfModelId(parseMethod)
      ? (selectedOcr(parseMethod) ??
        (imageModelOptions.some((group) =>
          group.options.some((item) => item.value === parseMethod),
        )
          ? ''
          : undefined))
      : undefined
  const effectiveMethod = pdfProvider || parseMethod
  const hint = setup?.pdfModel
  useEffect(() => {
    if (
      pdfProvider === undefined ||
      !parseMethod ||
      (hint?.id === parseMethod && hint.provider === pdfProvider)
    )
      return
    form.setValue(`setups.${index}.pdfModel`, {
      id: parseMethod,
      provider: pdfProvider,
    })
  }, [form, index, hint, parseMethod, pdfProvider])

  const parseMethodOptions = useMemo(() => {
    if (!fileFormat) {
      return []
    }

    if (fileFormat === ParserFileType.PDF) {
      return [
        ...parserPdfBuiltInParseMethodOptions,
        {
          label: 'MinerU',
          value: 'mineru',
          icon: <ProviderLogo provider="MinerU" size="sm" />,
        },
        {
          label: 'Mistral OCR',
          value: 'mistral ocr',
          icon: <ProviderLogo provider="Mistral OCR" size="sm" />,
        },
        {
          label: 'SoMark',
          value: 'somark',
          icon: <ProviderLogo provider="SoMark" size="sm" />,
        },
        {
          label: 'PaddleOCR',
          value: 'paddleocr',
          icon: <ProviderLogo provider="PaddleOCR" size="sm" />,
        },
        {
          label: 'OpenDataLoader',
          value: 'opendataloader',
          icon: <ProviderLogo provider="OpenDataLoader" size="sm" />,
        },
        ...pdfOCRModelOptions,
        ...buildModelOptions(imageModelOptions),
      ]
    }

    if (fileFormat === ParserFileType.Image) {
      return [
        { label: 'OCR', value: ParserParseMethod.OCR },
        ...buildModelOptions(imageModelOptions),
      ]
    }

    return ensureCurrentOption(
      buildFlatOptions(
        parserVisibleParseMethodsMap[
          fileFormat as keyof typeof parserVisibleParseMethodsMap
        ] || [],
        getParserParseMethodLabel,
      ),
      parseMethod,
      getParserParseMethodLabel(parseMethod),
    )
  }, [fileFormat, imageModelOptions, parseMethod, pdfOCRModelOptions])

  const mediaModelOptions = useMemo(() => {
    if (fileFormat === ParserFileType.Audio) {
      return buildModelOptions(speechModelOptions)
    }

    if (fileFormat === ParserFileType.Video) {
      return buildModelOptions(imageModelOptions)
    }

    return []
  }, [fileFormat, imageModelOptions, speechModelOptions])

  const showParseMethodField = parseMethodOptions.length > 0
  const showPreprocessField = preprocessOptions.length > 0
  const showTCADPOptions =
    (fileFormat === ParserFileType.PDF ||
      fileFormat === ParserFileType.Spreadsheet ||
      fileFormat === ParserFileType.Slides) &&
    isParserMethodEqual(parseMethod, ParserParseMethod.TCADPParser)
  const showMineruOptions =
    fileFormat === ParserFileType.PDF &&
    (isParserMethodEqual(effectiveMethod, 'mineru') ||
      isParserMethodFromProvider(effectiveMethod, 'MinerU'))
  const showPaddleOCROptions =
    fileFormat === ParserFileType.PDF &&
    (isParserMethodEqual(effectiveMethod, 'paddleocr') ||
      isParserMethodFromProvider(effectiveMethod, 'PaddleOCR'))
  const showOpenDataLoaderOptions =
    fileFormat === ParserFileType.PDF &&
    (isParserMethodEqual(effectiveMethod, 'opendataloader') ||
      isParserMethodFromProvider(effectiveMethod, 'OpenDataLoader'))
  const showPdfLanguageField =
    fileFormat === ParserFileType.PDF &&
    !!effectiveMethod &&
    !isParserMethodEqual(effectiveMethod, ParserParseMethod.DeepDOC) &&
    !isParserMethodEqual(effectiveMethod, ParserParseMethod.PlainText) &&
    !isParserMethodEqual(effectiveMethod, ParserParseMethod.TCADPParser) &&
    !showMineruOptions &&
    !showPaddleOCROptions &&
    !isParserMethodEqual(effectiveMethod, 'somark') &&
    !isParserMethodFromProvider(effectiveMethod, 'SoMark') &&
    !isParserMethodEqual(effectiveMethod, 'mistral ocr') &&
    !isParserMethodFromProvider(effectiveMethod, 'Mistral OCR') &&
    !showOpenDataLoaderOptions
  const showImageVisualFields =
    fileFormat === ParserFileType.Image &&
    !!parseMethod &&
    !isParserMethodEqual(parseMethod, ParserParseMethod.OCR)
  const showMediaFlattening = supportsParserMediaFlattening(fileFormat)
  const modelEmptyText =
    isImageModelLoading || isSpeechModelLoading || isOCRModelLoading
      ? t('common.loading', 'Loading...')
      : t('flow.noModels', 'No models available')

  const showAdvancedSection =
    showMediaFlattening ||
    showTCADPOptions ||
    showMineruOptions ||
    showPaddleOCROptions ||
    (fileFormat === ParserFileType.PDF &&
      isParserMethodEqual(parseMethod, ParserParseMethod.Docling)) ||
    showImageVisualFields ||
    fileFormat === ParserFileType.Video

  return (
    <div className="space-y-space-xl">
      <ParserBodySection title={t('flow.basic', 'Basic')}>
        <ParserSelectField
          control={form.control}
          name={`setups.${index}.fileFormat`}
          label={t('flow.fileFormat', 'File Format')}
          options={selectedFileTypeOptions}
          value={fileFormat}
          onValueChange={(value) => {
            form.setValue(`setups.${index}`, getDefaultParserSetup(value), {
              shouldDirty: true,
              shouldValidate: true,
            })
          }}
          triggerClassName={controlTriggerClassName}
        />

        <div className="grid gap-space-xl md:grid-cols-2">
          <ParserSelectField
            control={form.control}
            name={`setups.${index}.output_format`}
            label={t('flow.outputFormat', 'Output format')}
            options={outputOptions}
            value={currentOutputFormat}
            triggerClassName={controlTriggerClassName}
          />

          {showParseMethodField ? (
            <ParserSelectField
              control={form.control}
              name={`setups.${index}.parse_method`}
              label={t('flow.parserMethod', 'Parse method')}
              options={parseMethodOptions}
              modelState={
                fileFormat === ParserFileType.PDF ||
                fileFormat === ParserFileType.Image
                  ? modelState
                  : undefined
              }
              value={parseMethod}
              onValueChange={(value) => {
                if (
                  (fileFormat === ParserFileType.PDF ||
                    fileFormat === ParserFileType.Spreadsheet ||
                    fileFormat === ParserFileType.Slides) &&
                  isParserMethodEqual(value, ParserParseMethod.TCADPParser)
                ) {
                  form.setValue(
                    `setups.${index}.table_result_type`,
                    setup?.table_result_type ||
                      defaultSetup.table_result_type ||
                      '1',
                    { shouldDirty: true },
                  )
                  form.setValue(
                    `setups.${index}.markdown_image_response_type`,
                    setup?.markdown_image_response_type ||
                      defaultSetup.markdown_image_response_type ||
                      '1',
                    { shouldDirty: true },
                  )
                }

                if (
                  fileFormat === ParserFileType.PDF &&
                  (isParserMethodEqual(selectedOcr(value) ?? value, 'mineru') ||
                    isParserMethodFromProvider(value, 'MinerU'))
                ) {
                  form.setValue(
                    `setups.${index}.mineru_parse_method`,
                    setup?.mineru_parse_method ||
                      defaultSetup.mineru_parse_method ||
                      'auto',
                    { shouldDirty: true },
                  )
                  form.setValue(
                    `setups.${index}.mineru_formula_enable`,
                    setup?.mineru_formula_enable ??
                      defaultSetup.mineru_formula_enable ??
                      true,
                    { shouldDirty: true },
                  )
                  form.setValue(
                    `setups.${index}.mineru_table_enable`,
                    setup?.mineru_table_enable ??
                      defaultSetup.mineru_table_enable ??
                      true,
                    { shouldDirty: true },
                  )
                  form.setValue(
                    `setups.${index}.mineru_lang`,
                    setup?.mineru_lang || defaultSetup.mineru_lang || 'English',
                    { shouldDirty: true },
                  )
                }

                if (
                  fileFormat === ParserFileType.PDF &&
                  (isParserMethodEqual(
                    selectedOcr(value) ?? value,
                    'paddleocr',
                  ) ||
                    isParserMethodFromProvider(value, 'PaddleOCR'))
                ) {
                  form.setValue(
                    `setups.${index}.paddleocr_parse_method`,
                    setup?.paddleocr_parse_method ||
                      defaultSetup.paddleocr_parse_method ||
                      'raw',
                    { shouldDirty: true },
                  )
                }

                if (
                  fileFormat === ParserFileType.PDF &&
                  isParserMethodEqual(value, ParserParseMethod.Docling)
                ) {
                  form.setValue(
                    `setups.${index}.docling_parse_method`,
                    setup?.docling_parse_method ||
                      defaultSetup.docling_parse_method ||
                      'raw',
                    { shouldDirty: true },
                  )
                }
              }}
              emptyText={modelEmptyText}
              triggerClassName={controlTriggerClassName}
            />
          ) : null}
        </div>

        {showPreprocessField ? (
          <FormField
            control={form.control}
            name={`setups.${index}.preprocess`}
            render={({ field }) => (
              <FormItem className="space-y-space-md">
                <ParserFieldLabel>
                  {t('flow.preprocess.preprocess', 'Preprocess')}
                </ParserFieldLabel>
                <FormControl>
                  <MultiSelectWithSearch
                    options={preprocessOptions}
                    value={field.value || []}
                    onChange={(value) =>
                      field.onChange(
                        normalizeParserPreprocess(fileFormat, value),
                      )
                    }
                    triggerClassName={controlTriggerClassName}
                  />
                </FormControl>
              </FormItem>
            )}
          />
        ) : null}

        {(fileFormat === ParserFileType.Audio ||
          fileFormat === ParserFileType.Video) &&
        (mediaModelOptions.length > 0 ||
          !!currentLLMId ||
          modelState.loading ||
          modelState.error) ? (
          <ParserSelectField
            control={form.control}
            name={`setups.${index}.llm_id`}
            label={t('flow.model', 'Model')}
            options={mediaModelOptions}
            modelState={modelState}
            value={currentLLMId}
            placeholder={t('flow.selectModel', 'Select model')}
            emptyText={modelEmptyText}
            triggerClassName={controlTriggerClassName}
          />
        ) : null}

        {fileFormat === ParserFileType.Email ? (
          <FormField
            control={form.control}
            name={`setups.${index}.fields`}
            render={({ field }) => (
              <FormItem className="space-y-space-md">
                <ParserFieldLabel>
                  {t('flow.fields', 'Fields')}
                </ParserFieldLabel>
                <FormControl>
                  <MultiSelectWithSearch
                    options={emailFieldOptions}
                    value={field.value || []}
                    onChange={field.onChange}
                    triggerClassName={controlTriggerClassName}
                  />
                </FormControl>
              </FormItem>
            )}
          />
        ) : null}
      </ParserBodySection>

      {showAdvancedSection ? (
        <ParserBodySection title={t('flow.advanced', 'Advanced')} subtle>
          <ParserSetupAdvancedFields
            index={index}
            fileFormat={fileFormat}
            parseMethod={effectiveMethod}
            setup={setup}
            controlTriggerClassName={controlTriggerClassName}
            showPdfLanguageField={showPdfLanguageField}
            showTCADPOptions={showTCADPOptions}
            showMineruOptions={showMineruOptions}
            showPaddleOCROptions={showPaddleOCROptions}
            showImageVisualFields={showImageVisualFields}
            showMediaFlattening={showMediaFlattening}
          />
        </ParserBodySection>
      ) : null}
    </div>
  )
}
