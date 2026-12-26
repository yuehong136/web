import { useId, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import type {
  FormField,
  SubmitInteraction,
  Waiting,
} from '@/lib/runs/contract.generated'
import { getCurrentLanguage } from '@/locales/i18n'
import type { ReleaseLabels } from '../release-labels'
import {
  emptyValues,
  fieldId,
  readForm,
  type FormProblem,
} from '../run-form-values'

interface FieldProps {
  field: FormField
  label: string
  value: string | boolean
  problem?: FormProblem
  disabled: boolean
  onChange: (value: string | boolean) => void
}

function Field({
  field,
  label,
  value,
  problem,
  disabled,
  onChange,
}: FieldProps) {
  const { t } = useTranslation()
  const id = useId()
  const hint = `${id}-problem`
  const name = (
    <Label htmlFor={id} className="flex items-baseline gap-space-xs">
      {label}
      {field.optional ? (
        <span className="text-xs font-normal text-fg-subtle">
          {t('runs.form.optional')}
        </span>
      ) : null}
    </Label>
  )
  if (typeof value === 'boolean')
    return (
      <div className="flex items-center justify-between gap-space-base">
        {name}
        <Switch
          id={id}
          aria-label={label}
          checked={value}
          disabled={disabled}
          onCheckedChange={onChange}
        />
      </div>
    )
  const shared = {
    id,
    value,
    disabled,
    'aria-required': !field.optional,
    'aria-invalid': Boolean(problem),
    'aria-describedby': problem ? hint : undefined,
  }
  return (
    <div className="flex flex-col gap-space-xs">
      {name}
      {field.type === 'paragraph' ? (
        <Textarea
          {...shared}
          rows={4}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <Input
          {...shared}
          inputMode={field.type === 'number' ? 'decimal' : undefined}
          autoComplete="off"
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {problem ? (
        <p id={hint} className="text-sm text-danger-fg">
          {t(`runs.form.${problem}`)}
        </p>
      ) : null}
    </div>
  )
}

interface RunFormProps {
  waiting: Waiting
  labels: ReleaseLabels
  pending: boolean
  /** The outcome of the last submission is not known: nothing may change. */
  locked: boolean
  onSubmit: (response: SubmitInteraction['response']) => void
}

/** The form that a run waits for. What is typed stays when sending fails. */
export function RunForm({
  waiting,
  labels,
  pending,
  locked,
  onSubmit,
}: RunFormProps) {
  const { t } = useTranslation()
  const root = useRef<HTMLFormElement>(null)
  const [values, setValues] = useState(() => emptyValues(waiting.forms))
  const [problems, setProblems] = useState<Record<string, FormProblem>>({})
  const disabled = pending || locked
  const forms = Object.entries(waiting.forms)
  const until = new Intl.DateTimeFormat(getCurrentLanguage(), {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(waiting.expires_at))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (disabled) return
    const read = readForm(waiting.forms, values)
    setProblems(read.problems)
    if (!Object.keys(read.problems).length) return onSubmit(read.response)
    // Rendered with its text first, so that both are read out together.
    requestAnimationFrame(() =>
      root.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus(),
    )
  }

  return (
    <form
      ref={root}
      noValidate
      onSubmit={submit}
      aria-label={t('runs.form.title')}
      className="flex flex-col gap-space-md rounded-radius-lg border border-line bg-surface p-space-md"
    >
      <div>
        <h2 className="text-base font-semibold text-fg">
          {t('runs.form.title')}
        </h2>
        <p className="mt-space-2xs text-sm text-fg-muted">
          {t('runs.form.until', { time: until })}
        </p>
      </div>
      {forms.map(([component, fields]) => (
        <fieldset key={component} className="flex flex-col gap-space-base">
          {forms.length > 1 ? (
            <legend className="mb-space-sm text-sm font-medium text-fg">
              {labels.node(component)}
            </legend>
          ) : null}
          {Object.entries(fields).map(([name, field]) => (
            <Field
              key={name}
              field={field}
              label={labels.field(component, name)}
              value={values[component][name]}
              problem={problems[fieldId(component, name)]}
              disabled={disabled}
              onChange={(value) =>
                setValues((current) => ({
                  ...current,
                  [component]: { ...current[component], [name]: value },
                }))
              }
            />
          ))}
        </fieldset>
      ))}
      <Button type="submit" className="self-end" disabled={disabled}>
        {t(pending ? 'runs.form.submitting' : 'runs.form.submit')}
      </Button>
    </form>
  )
}
