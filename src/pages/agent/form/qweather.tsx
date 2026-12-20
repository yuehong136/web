import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { Form } from '@/components/ui/form'
import { initialQWeatherValues } from '../constant'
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
import {
  ToolSelectField,
  ToolTextField,
  useFlowLabel,
} from './tool/tool-fields'

const languages = [
  'zh',
  'zh-hant',
  'en',
  'de',
  'es',
  'fr',
  'it',
  'ja',
  'ko',
  'ru',
  'hi',
  'th',
  'ar',
  'pt',
  'bn',
  'ms',
  'nl',
  'el',
  'la',
  'sv',
  'id',
  'pl',
  'tr',
  'cs',
  'et',
  'vi',
  'fil',
  'fi',
  'he',
  'is',
  'nb',
] as const
const tools = z.object({
  web_apikey: z.string(),
  user_type: z.enum(['free', 'paid']),
  type: z.enum(['weather', 'indices', 'airquality']),
  lang: z.enum(languages),
  time_period: z.enum(['now', '3d', '7d', '10d', '15d', '30d']),
})
const schema = tools.extend({
  query: z.string(),
  outputs: z.record(z.string(), z.unknown()),
})

function WeatherFields() {
  const t = useFlowLabel()
  const kind = useWatch({ name: 'type' })
  const choices = (name: string, values: readonly string[]) =>
    values.map((value) => ({
      value,
      label: t(`qWeather${name}Options.${value}`, value),
    }))
  return (
    <>
      <ToolTextField
        type="password"
        name="web_apikey"
        label={t('webApiKey', 'Web API key')}
      />
      <ToolSelectField
        name="user_type"
        label={t('userType', 'User type')}
        options={choices('UserType', tools.shape.user_type.options)}
      />
      <ToolSelectField
        name="type"
        label={t('type', 'Type')}
        options={choices('Type', tools.shape.type.options)}
      />
      {kind === 'weather' && (
        <ToolSelectField
          name="time_period"
          label={t('timePeriod', 'Time period')}
          options={choices('TimePeriod', tools.shape.time_period.options)}
        />
      )}
      <ToolSelectField
        searchable
        name="lang"
        label={t('lang', 'Language')}
        options={choices('Lang', languages)}
      />
    </>
  )
}

export function QWeatherForm({ node }: INextOperatorForm) {
  const values = useFormValues(initialQWeatherValues, node)
  const form = useForm({ resolver: zodResolver(schema), defaultValues: values })
  useWatchFormChange(node?.id, form)
  return (
    <Form {...form}>
      <FormWrapper>
        <QueryVariable />
        <WeatherFields />
        <Output list={transferOutputs(initialQWeatherValues.outputs)} />
      </FormWrapper>
    </Form>
  )
}

export function QWeatherToolForm({ node }: INextOperatorForm) {
  return (
    <ToolConfigForm node={node} schema={tools}>
      <WeatherFields />
    </ToolConfigForm>
  )
}
