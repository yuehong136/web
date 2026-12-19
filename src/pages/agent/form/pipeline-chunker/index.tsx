import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { MultiSelectWithSearch } from '@/components/ui/multi-select-with-search'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { AgentGlobals } from '../../constant/agent-globals'
import { useBuildPromptVariableOptions } from '../../hooks/use-get-begin-query'
import { useWatchFormChange } from '../../hooks/use-watch-form-change'
import type { INextOperatorForm } from '../../types'
import { FormWrapper, Output, transferOutputs } from '../components'
import {
  filterQueryVariableOptionGroupsByTypes,
  flattenQueryVariableOptions,
  normalizeVariableReference,
} from '../components/query-variable-utils'
import { initialPipelineChunker, parsers } from './defaults'

export function PipelineChunkerForm({ node }: INextOperatorForm) {
  const { t } = useTranslation()
  const variables = useBuildPromptVariableOptions(node?.id)
  const options = flattenQueryVariableOptions(
    filterQueryVariableOptionGroupsByTypes(variables, ['file']),
  )
    .filter((option) => option.value !== AgentGlobals.SysFiles)
    .map((option) => ({
      value: option.value,
      label:
        option.value === AgentGlobals.SysFileRefs
          ? t('agent.fileChunks.uploads')
          : `${option.parentLabel ?? option.groupLabel} · ${option.label}`,
    }))
  const form = useForm<typeof initialPipelineChunker>({
    defaultValues: { ...initialPipelineChunker, ...node?.data.form },
  })
  useWatchFormChange(node?.id, form)
  const from = useWatch({ control: form.control, name: 'from_page' })
  const to = useWatch({ control: form.control, name: 'to_page' })
  return (
    <Form {...form}>
      <FormWrapper>
        <FormField
          control={form.control}
          name="inputs"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('agent.fileChunks.inputs')}</FormLabel>
              <FormControl>
                <MultiSelectWithSearch
                  value={field.value.map(normalizeVariableReference)}
                  options={options}
                  onChange={(refs) =>
                    field.onChange(refs.map((ref) => `{${ref}}`))
                  }
                />
              </FormControl>
              {field.value.length === 0 && (
                <FormDescription role="alert">
                  {t('agent.fileChunks.required')}
                </FormDescription>
              )}
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="parser_id"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('agent.fileChunks.method')}</FormLabel>
              <FormControl>
                <SelectWithSearch
                  value={field.value === 'general' ? 'naive' : field.value}
                  options={parsers.map((value) => ({
                    value,
                    label: t(`agent.fileChunks.parsers.${value}`),
                  }))}
                  onChange={field.onChange}
                />
              </FormControl>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="lang"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('agent.fileChunks.language')}</FormLabel>
              <FormControl>
                <SelectWithSearch
                  value={field.value}
                  options={[
                    { value: 'English', label: t('agent.fileChunks.english') },
                    { value: 'Chinese', label: t('agent.fileChunks.chinese') },
                  ]}
                  onChange={field.onChange}
                />
              </FormControl>
            </FormItem>
          )}
        />
        <div className="grid grid-cols-2 gap-space-sm">
          {(['from_page', 'to_page'] as const).map((name) => (
            <FormField
              key={name}
              control={form.control}
              name={name}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t(`agent.fileChunks.${name}`)}</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min={1}
                      step={1}
                      placeholder={t('agent.fileChunks.last')}
                      value={
                        name === 'from_page'
                          ? field.value + 1
                          : field.value === initialPipelineChunker.to_page
                            ? ''
                            : field.value
                      }
                      onChange={(event) => {
                        const n = event.target.valueAsNumber
                        if (!event.target.value)
                          field.onChange(initialPipelineChunker[name])
                        else if (Number.isSafeInteger(n) && n >= 1)
                          field.onChange(name === 'from_page' ? n - 1 : n)
                      }}
                    />
                  </FormControl>
                </FormItem>
              )}
            />
          ))}
        </div>
        {to <= from && (
          <p role="alert" className="text-sm text-danger-fg">
            {t('agent.fileChunks.invalid')}
          </p>
        )}
        <Output list={transferOutputs(initialPipelineChunker.outputs)} />
      </FormWrapper>
    </Form>
  )
}
