import { lazy, Suspense, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { Form, FormField } from '@/components/ui/form'
import { initialCompilerValues, pipelineGroups } from '../constant/compiler'
import { useCompilerGroups } from '../hooks/use-compiler-groups'
import { useFormValues } from '../hooks/use-form-values'
import { useWatchFormChange } from '../hooks/use-watch-form-change'
import type { INextOperatorForm } from '../types'
import { FormWrapper, Output, buildOutputList } from './components'
import { LLMSelectField } from './components/llm-select-field'

const CreateCompilerGroup = lazy(async () => {
  const { CreateCompilerGroup } = await import('./create-compiler-group')
  return { default: CreateCompilerGroup }
})

export function CompilerForm({ node }: INextOperatorForm) {
  const { t } = useTranslation()
  const { shared, groups, options } = useCompilerGroups()
  const opener = useRef<HTMLButtonElement>(null)
  const [creation, setCreation] = useState<{ canSelect: boolean } | null>(null)
  const values = useFormValues(initialCompilerValues, node)
  const form = useForm<typeof initialCompilerValues>({ defaultValues: values })
  useWatchFormChange(node?.id, form)
  return (
    <Form {...form}>
      <FormWrapper>
        <LLMSelectField placeholder={t('flow.compilerModelFallback')} />
        <FormField
          control={form.control}
          name="compilation_template_group_ids"
          render={({ field }) => {
            // Persisted compiler nodes may run several groups. Only a deliberate
            // choice replaces those IDs, and the execution contract stays a list.
            const selected = Array.isArray(field.value) ? field.value : []
            const missing = selected.filter(
              (id) => !options.some((option) => option.id === id),
            )
            return (
              <fieldset className="min-w-0 space-y-space-sm text-sm">
                <legend className="font-medium">
                  {t('flow.compilerGroups')}
                </legend>
                {shared ? (
                  <p className="text-fg-muted">{t('flow.compilerOwner')}</p>
                ) : groups.isError ? (
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() => void groups.refetch()}
                  >
                    {t('common.retry')}
                  </Button>
                ) : groups.isPending ? (
                  t('common.loading')
                ) : (
                  <>
                    {!options.length && (
                      <p className="text-fg-muted">{t('flow.compilerEmpty')}</p>
                    )}
                    {selected.length > 1 && (
                      <div className="space-y-space-xs text-fg-muted">
                        <p>
                          {t('flow.compilerSavedGroups', {
                            total: selected.length,
                          })}
                        </p>
                        <ul className="list-inside list-disc break-words">
                          {selected.map((id, index) => (
                            <li key={index}>
                              {options.find((item) => item.id === id)?.name ??
                                id}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {!!options.length && (
                      <SelectWithSearch
                        ariaLabel={t('flow.compilerGroups')}
                        placeholder={t('flow.compilerGroups')}
                        options={options.map(({ id, name, templates }) => ({
                          label: name,
                          value: id,
                          description: templates.some(
                            ({ kind }) => kind === 'tree',
                          )
                            ? t('flow.compilerTree')
                            : undefined,
                        }))}
                        allowClear
                        value={selected.length === 1 ? selected[0] : ''}
                        onChange={(id) => field.onChange(id ? [id] : [])}
                      />
                    )}
                    <Button
                      ref={opener}
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-haspopup="dialog"
                      aria-expanded={!!creation}
                      onClick={() =>
                        setCreation({ canSelect: !selected.length })
                      }
                    >
                      <Plus aria-hidden="true" />
                      {t('knowledge.compilation.newGroup')}
                    </Button>
                    {!!missing.length && (
                      <Button
                        variant="outline"
                        type="button"
                        onClick={() =>
                          field.onChange(
                            selected.filter((id) => !missing.includes(id)),
                          )
                        }
                      >
                        {t('flow.compilerMissing', { count: missing.length })}
                      </Button>
                    )}
                  </>
                )}
              </fieldset>
            )
          }}
        />
        <Output list={buildOutputList(initialCompilerValues.outputs)} />
      </FormWrapper>
      {creation && !shared && (
        <Suspense fallback={<p role="status">{t('common.loading')}</p>}>
          <CreateCompilerGroup
            returnFocusRef={opener}
            canSelect={creation.canSelect}
            onDone={(group) => {
              if (
                creation.canSelect &&
                group?.id?.trim() &&
                pipelineGroups([group]).length &&
                !form.getValues('compilation_template_group_ids')?.length
              ) {
                form.setValue('compilation_template_group_ids', [group.id], {
                  shouldDirty: true,
                  shouldValidate: true,
                })
              }
              setCreation(null)
            }}
          />
        </Suspense>
      )}
    </Form>
  )
}
