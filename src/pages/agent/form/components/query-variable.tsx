import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useBuildPromptVariableOptions } from '../../hooks/use-get-begin-query'
import { VariableSelect } from './variable-select'
import {
  normalizeVariableReference,
  type QueryVariableOptionGroup,
} from './query-variable-utils'

type QueryVariableProps = {
  name?: string
  label?: string
  hideLabel?: boolean
  className?: string
  triggerClassName?: string
  onChange?: (value: string) => void
  types?: string[]
  nodeId?: string
  optionGroups?: QueryVariableOptionGroup[]
}

export function QueryVariable({
  name = 'query',
  label,
  hideLabel = false,
  className,
  triggerClassName,
  onChange,
  types,
  nodeId,
  optionGroups,
}: QueryVariableProps) {
  const { t } = useTranslation()
  const form = useFormContext()
  const promptOptionGroups = useBuildPromptVariableOptions(nodeId)

  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          {!hideLabel && (
            <FormLabel>{label || t('flow.query', 'Query')}</FormLabel>
          )}
          <FormControl>
            <VariableSelect
              ref={field.ref}
              onBlur={field.onBlur}
              options={optionGroups ?? promptOptionGroups}
              value={normalizeVariableReference(field.value)}
              onChange={(val) => {
                const nextValue = normalizeVariableReference(val)
                field.onChange(nextValue)
                onChange?.(nextValue)
              }}
              placeholder={t('flow.selectVariable', 'Select variable')}
              triggerClassName={triggerClassName}
              types={types}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
