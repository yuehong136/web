import { useTranslation } from 'react-i18next'
import {
  AutoKeywordsFormField,
  AutoQuestionsFormField,
  LayoutRecognizeFormField,
  MinerUOptionsFormField,
} from '@/components/forms/KnowledgeFormFields'
import { AdvancedOptions, type AdvancedOption } from '../advanced-options'

/** What the language model adds to each chunk, for every method that can. */
export function useEnhancements(): AdvancedOption[] {
  const { t } = useTranslation()
  return [
    {
      name: 'parser_config.auto_keywords',
      label: t('knowledge.settings.fields.autoKeywords'),
    },
    {
      name: 'parser_config.auto_questions',
      label: t('knowledge.settings.fields.autoQuestions'),
    },
  ]
}

export function EnhancementOptions() {
  return (
    <AdvancedOptions options={useEnhancements()}>
      <AutoKeywordsFormField />
      <AutoQuestionsFormField />
    </AdvancedOptions>
  )
}

/** The methods for documents that may be PDFs, cut up without settings. */
export function PdfConfiguration() {
  return (
    <div className="space-y-space-lg">
      <LayoutRecognizeFormField />
      <MinerUOptionsFormField />
      <EnhancementOptions />
    </div>
  )
}
