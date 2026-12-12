import { Button } from '@/components/ui/button'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useExpandedVariableOptions } from '../../hooks/use-build-structured-output'
import { useFieldArray, useFormContext } from 'react-hook-form'
import { JsonSchemaDataType } from '../../constant'
import { useBuildPromptVariableOptions } from '../../hooks/use-get-begin-query'
import type { FormListHeaderProps } from './dynamic-form-header'
import { DynamicFormHeader } from './dynamic-form-header'
import { QueryVariable } from './query-variable'
type QueryVariableListProps = {
  name?: string
  types?: (typeof JsonSchemaDataType)[keyof typeof JsonSchemaDataType][]
} & FormListHeaderProps

export function QueryVariableList({
  name = 'query',
  types,
  label,
  tooltip,
}: QueryVariableListProps) {
  const form = useFormContext()
  const optionGroups = useBuildPromptVariableOptions()

  const { t } = useTranslation()
  const available = useExpandedVariableOptions(optionGroups, types)
  const firstValue = available[0]?.options[0]?.value

  const { fields, remove, append } = useFieldArray({
    name,
    control: form.control,
  })

  return (
    <section className="space-y-space-sm">
      <DynamicFormHeader
        label={label}
        tooltip={tooltip}
        onClick={() => append({ input: firstValue ?? '' })}
        disabled={firstValue === undefined}
      />
      <div className="space-y-space-lg">
        {fields.map((field, index) => {
          const nameField = `${name}.${index}.input`

          return (
            <div key={field.id} className="flex gap-space-sm">
              <QueryVariable
                name={nameField}
                hideLabel
                className="flex-1"
                types={types}
              />
              <Button
                type="button"
                aria-label={t('common.remove')}
                variant="ghost"
                onClick={() => remove(index)}
              >
                <X className="text-fg-muted" />
              </Button>
            </div>
          )
        })}
      </div>
    </section>
  )
}
