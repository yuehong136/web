import { useTranslation } from 'react-i18next'
import { useFormContext } from 'react-hook-form'
import { AlertTriangle, ExternalLink } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ROUTES } from '@/constants'
import { usePDFParserOptions } from '@/hooks/use-pdf-parser-options'
import type { PDFParserOption } from '@/lib/knowledge/pdf-parser-options'
import { Button } from '@/components/ui/button'
import { ProviderIcon } from '@/components/ui/provider-icon'
import { ModelSelect } from '@/components/models/model-select'
import { modelOptions } from '@/components/models/model-select-options'
import { type SelectOptionGroup } from '@/components/ui/select-with-search'
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { FieldHelp, stackedLabelClass } from './stacked-field'

interface LayoutRecognizeFormFieldProps {
  name?: string
  /** The look of the agent panels: help behind an icon and always in full. */
  horizontal?: false
  className?: string
  // Kept for existing Agent callers; ancillary OCR fields are rendered by consumers.
  showMineruOptions?: boolean
  showPaddleocrOptions?: boolean
}

export function LayoutRecognizeFormField({
  name = 'parser_config.layout_recognize',
  horizontal,
  className,
}: LayoutRecognizeFormFieldProps) {
  const { t } = useTranslation()
  const form = useFormContext()
  const stacked = horizontal !== false
  const { options, models, isLoading, isError, refetch } = usePDFParserOptions()
  const modelCount = options.filter(
    (option) => option.kind !== 'builtin',
  ).length
  const label = (option: PDFParserOption) =>
    option.kind === 'builtin' ? (
      option.value === 'Plain Text' ? (
        t('knowledge.settings.options.layoutParser.plainText')
      ) : (
        option.label
      )
    ) : (
      <span className="flex min-w-0 items-center justify-between gap-space-sm">
        <span aria-hidden="true" className="shrink-0">
          <ProviderIcon
            provider={option.provider ?? ''}
            className="size-icon-md"
            size={20}
          />
        </span>
        <span className="min-w-0 flex-1 truncate">
          {option.provider} / {option.label}
        </span>
        <span className="shrink-0 text-xs text-warning-fg">
          {t('knowledge.settings.pdfParser.experimental')}
        </span>
      </span>
    )
  const groups: SelectOptionGroup[] = (['builtin', 'ocr', 'vision'] as const)
    .map((kind) => ({
      label: t(`knowledge.settings.pdfParser.groups.${kind}`),
      options: options
        .filter((option) => option.kind === kind)
        .map((option) => ({ value: option.value, label: label(option) })),
    }))
    .filter((group) => group.options.length > 0)

  const fieldLabel = t('knowledge.settings.fields.layoutParser')
  const configure = (
    <Button
      asChild
      type="button"
      size="sm"
      variant="link"
      className="h-auto px-0"
    >
      <a
        href={ROUTES.SETTINGS_MODEL_PROVIDERS}
        target="_blank"
        rel="noopener noreferrer"
      >
        {t('knowledge.settings.pdfParser.configure')}
        <ExternalLink aria-hidden="true" className="size-icon-sm" />
      </a>
    </Button>
  )
  const none =
    !isLoading && !isError && modelCount === 0 ? (
      <p>{t('knowledge.settings.pdfParser.empty')}</p>
    ) : null
  const scope = <p>{t('knowledge.settings.pdfParser.scope')}</p>
  const cost = <p>{t('knowledge.settings.pdfParser.costHint')}</p>

  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => {
        const selected = options.find((option) => option.value === field.value)
        const savedOnly = !!field.value && !selected
        const costly = savedOnly || (!!selected && selected.kind !== 'builtin')
        return (
          <FormItem
            className={cn(
              stacked ? 'space-y-space-xs' : 'space-y-space-sm',
              className,
            )}
          >
            {stacked ? (
              <FormLabel className={stackedLabelClass}>{fieldLabel}</FormLabel>
            ) : (
              <FormLabel
                tooltip={t('knowledge.settings.fields.layoutParserTooltip')}
                className="text-sm text-fg-muted"
              >
                {fieldLabel}
              </FormLabel>
            )}
            <FormControl>
              <ModelSelect
                value={field.value}
                onChange={field.onChange}
                options={groups}
                allowPartialOptions
                knownOptions={
                  modelOptions(models, ['ocr', 'image2text']).knownOptions
                }
                loading={isLoading}
                error={isError}
                onRetry={refetch}
                ariaLabel={fieldLabel}
                placeholder={t(
                  'knowledge.settings.fields.layoutParserPlaceholder',
                )}
                searchPlaceholder={t('knowledge.settings.pdfParser.search')}
                emptyText={t('knowledge.settings.pdfParser.noMatches')}
              />
            </FormControl>
            <div
              aria-live="polite"
              aria-busy={isLoading}
              className="space-y-space-xs text-xs text-fg-muted empty:hidden"
            >
              {!stacked && none}
              {savedOnly && !isLoading && (
                <p className="flex items-start gap-space-xs text-warning-fg">
                  <AlertTriangle
                    aria-hidden="true"
                    className="size-icon-sm shrink-0"
                  />
                  {t(
                    isError
                      ? 'knowledge.settings.pdfParser.savedUnverified'
                      : 'knowledge.settings.pdfParser.savedUnavailable',
                  )}
                </p>
              )}
              {!stacked && scope}
              {(!stacked || costly) && cost}
            </div>
            {stacked ? (
              <FieldHelp
                label={fieldLabel}
                hint={t('knowledge.settings.fields.layoutParserHint')}
                details={
                  <>
                    <p>{t('knowledge.settings.fields.layoutParserTooltip')}</p>
                    {none}
                    {scope}
                    {!costly && cost}
                    {configure}
                  </>
                }
              />
            ) : (
              configure
            )}
            <FormMessage />
          </FormItem>
        )
      }}
    />
  )
}
