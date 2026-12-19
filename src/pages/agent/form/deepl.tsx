import { Form } from '@/components/ui/form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import {
  initialDeepLValues,
  sourceLanguages,
  targetLanguages,
} from '../constant/deepl'
import { useFormValues } from '../hooks/use-form-values'
import { useWatchFormChange } from '../hooks/use-watch-form-change'
import type { INextOperatorForm } from '../types'
import {
  FormWrapper,
  Output,
  QueryVariable,
  transferOutputs,
} from './components'
import { ToolConfigForm } from './tool/tool-config-form'
import { ToolSelectField } from './tool/tool-fields'

const schema = z.object({
  source_lang: z.enum(sourceLanguages),
  target_lang: z.enum(targetLanguages),
  query: z.string().optional(),
  outputs: z.record(z.string(), z.unknown()).optional(),
})

function TranslationSettings() {
  const { t, i18n } = useTranslation()
  const languages = new Intl.DisplayNames(i18n.language, { type: 'language' })
  const option = (value: string) => ({
    value,
    label: `${languages.of(value)} · ${value}`,
  })
  return (
    <>
      <ToolSelectField
        name="source_lang"
        label={t('flow.sourceLang')}
        options={sourceLanguages.map(option)}
        searchable
      />
      <ToolSelectField
        name="target_lang"
        label={t('flow.targetLang')}
        options={targetLanguages.map(option)}
        searchable
      />
    </>
  )
}

export function DeepLForm({ node }: INextOperatorForm) {
  const values = useFormValues(initialDeepLValues, node)
  const form = useForm({ resolver: zodResolver(schema), defaultValues: values })
  useWatchFormChange(node?.id, form)
  return (
    <Form {...form}>
      <FormWrapper>
        <QueryVariable types={['string']} />
        <TranslationSettings />
        <Output list={transferOutputs(initialDeepLValues.outputs)} />
      </FormWrapper>
    </Form>
  )
}

export function DeepLToolForm({ node }: INextOperatorForm) {
  return (
    <ToolConfigForm node={node} schema={schema}>
      <TranslationSettings />
    </ToolConfigForm>
  )
}
