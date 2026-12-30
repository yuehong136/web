import { lazy, Suspense, useRef, useState } from 'react'
import { Plus, Library, Layers, FileText } from 'lucide-react'
import { useForm, useWatch, type ResolverResult } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { Form } from '@/components/ui/form'
import {
  compilerSelection,
  initialCompilerValues,
  pipelineGroups,
  selectCompiler,
  type CompilerFormValues,
  type CompilerSelection,
} from '../constant/compiler'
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
  const catalogue = useCompilerGroups()
  const { shared, pending, failed, sections, entries } = catalogue
  const opener = useRef<HTMLButtonElement>(null)
  const [creation, setCreation] = useState<{ canSelect: boolean } | null>(null)
  const values = useFormValues(initialCompilerValues, node)
  const form = useForm<CompilerFormValues>({
    defaultValues: values,
    resolver: (input): ResolverResult<CompilerFormValues> =>
      compilerSelection(input) === 'invalid'
        ? {
            values: {},
            errors: {
              root: {
                compiler: {
                  type: 'selection',
                  message: t('flow.compilerReselect'),
                },
              },
            },
          }
        : { values: input, errors: {} },
  })
  useWatchFormChange(node?.id, form)
  const selection = compilerSelection(useWatch({ control: form.control }))
  const chosen =
    selection && selection !== 'invalid'
      ? entries.find(
          ({ id, field }) => id === selection.id && field === selection.field,
        )
      : undefined
  const missing =
    selection && selection !== 'invalid' && !chosen && !pending && !failed
  const apply = (next?: CompilerSelection) => {
    form.reset(selectCompiler(form.getValues(), next), {
      keepDefaultValues: true,
      keepTouched: true,
    })
  }
  return (
    <Form {...form}>
      <FormWrapper>
        {shared ? (
          <p className="text-sm text-fg-muted">{t('flow.compilerOwner')}</p>
        ) : (
          <>
            <fieldset className="min-w-0 space-y-space-sm text-sm">
              <legend className="font-medium">
                {t('flow.compilerSource')}
              </legend>
              {selection === 'invalid' && (
                <p role="alert" className="text-danger-fg">
                  {t('flow.compilerReselect')}
                </p>
              )}
              {missing && (
                <p role="alert" className="text-danger-fg">
                  {t('flow.compilerMissing')}
                </p>
              )}
              {failed && (
                <div
                  role="alert"
                  className="flex items-center justify-between gap-space-sm text-fg-muted"
                >
                  <span>{t('flow.compilerLoadError')}</span>
                  <Button
                    variant="outline"
                    type="button"
                    size="sm"
                    onClick={catalogue.retry}
                  >
                    {t('common.retry')}
                  </Button>
                </div>
              )}
              {pending && (
                <output className="text-fg-muted">{t('common.loading')}</output>
              )}
              {!pending && !failed && !entries.length && (
                <p className="text-fg-muted">{t('flow.compilerEmpty')}</p>
              )}
              {!!entries.length && (
                <SelectWithSearch
                  ariaLabel={t('flow.compilerSource')}
                  placeholder={t('flow.compilerPlaceholder')}
                  options={sections.map((section) => ({
                    ...section,
                    options: section.options.map((item) => {
                      const Icon =
                        item.field === 'compilation_template_group_id'
                          ? Layers
                          : item.field === 'compilation_template_id'
                            ? FileText
                            : Library
                      return {
                        ...item,
                        icon: (
                          <Icon
                            aria-hidden="true"
                            className="size-icon-sm shrink-0 text-fg-muted"
                          />
                        ),
                      }
                    }),
                  }))}
                  allowClear
                  value={chosen?.value ?? ''}
                  onChange={(value) => {
                    const entry = entries.find((item) => item.value === value)
                    if (!value || entry) apply(entry)
                  }}
                />
              )}
              {chosen?.description && (
                <p className="text-xs break-words text-fg-muted">
                  {chosen.description}
                </p>
              )}
              {catalogue.personalAvailable && (
                <Button
                  ref={opener}
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-haspopup="dialog"
                  aria-expanded={!!creation}
                  onClick={() => setCreation({ canSelect: !selection })}
                >
                  <Plus aria-hidden="true" />
                  {t('knowledge.compilation.newGroup')}
                </Button>
              )}
            </fieldset>
            <LLMSelectField placeholder={t('flow.compilerModelFallback')} />
          </>
        )}
        <Output list={buildOutputList(initialCompilerValues.outputs)} />
      </FormWrapper>
      {creation && !shared && (
        <Suspense fallback={<output>{t('common.loading')}</output>}>
          <CreateCompilerGroup
            returnFocusRef={opener}
            canSelect={creation.canSelect}
            onDone={(group) => {
              if (
                creation.canSelect &&
                group?.id?.trim() &&
                pipelineGroups([group]).length &&
                !compilerSelection(form.getValues())
              ) {
                apply({ field: 'compilation_template_group_id', id: group.id })
              }
              setCreation(null)
            }}
          />
        </Suspense>
      )}
    </Form>
  )
}
