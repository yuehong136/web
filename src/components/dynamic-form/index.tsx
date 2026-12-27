'use client'

import * as React from 'react'
import { useTranslation } from 'react-i18next'
import {
  useForm,
  Controller,
  type FieldValues,
  type UseFormReturn,
} from 'react-hook-form'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { FormTooltip } from '@/components/ui/tooltip'
import { Label } from '@/components/ui/label'
import {
  FormFieldType,
  type FormFieldConfig,
  type FormFieldShowWhen,
} from '@/pages/settings/datasource/types'
import { TagEditor } from '@/components/ui/tag-editor'
import { Eye, EyeOff } from 'lucide-react'
import './dynamic-form.css'

/** A titled part of a long form. Left out while none of its fields show. */
export interface FormSection {
  key: string
  /** Lets the page lead to this part of the form. */
  id?: string
  title: React.ReactNode
  description?: React.ReactNode
  fields: FormFieldConfig[]
  /** Below the fields, e.g. a button that tries them. */
  footer?: React.ReactNode
}

interface DynamicFormRootProps<T extends FieldValues> {
  /** For a submit button outside the form element. */
  id?: string
  fields?: FormFieldConfig[]
  /** The fields in titled groups, instead of one flat list. */
  sections?: FormSection[]
  onSubmit: (data: T) => void
  defaultValues?: Partial<T>
  children?: React.ReactNode
  className?: string
  labelClassName?: string
}

// Context for form instance
const FormContext = React.createContext<UseFormReturn<any> | null>(null)

export const useFormInstance = () => {
  const context = React.useContext(FormContext)
  if (!context) {
    throw new Error('useFormInstance must be used within DynamicForm.Root')
  }
  return context
}

/**
 * 检查字段是否应该显示
 */
const shouldShowField = (
  showWhen: FormFieldShowWhen | FormFieldShowWhen[] | undefined,
  formValues: Record<string, any>,
): boolean => {
  if (!showWhen) return true
  if (Array.isArray(showWhen)) {
    return showWhen.every((condition) => shouldShowField(condition, formValues))
  }

  const fieldValue = getNestedValue(formValues, showWhen.field)
  if (Array.isArray(showWhen.value)) {
    return showWhen.value.includes(fieldValue)
  }
  return fieldValue === showWhen.value
}

/**
 * 获取嵌套对象的值
 */
const getNestedValue = (obj: Record<string, any>, path: string): any => {
  return path.split('.').reduce((acc, part) => acc?.[part], obj)
}

function RevealButton({
  shown,
  onToggle,
  className,
}: {
  shown: boolean
  onToggle: () => void
  className?: string
}) {
  const { t } = useTranslation()
  const Icon = shown ? EyeOff : Eye
  return (
    <button
      type="button"
      aria-label={t(
        shown
          ? 'settings.admin.login.hidePassword'
          : 'settings.admin.login.showPassword',
      )}
      onClick={onToggle}
      className={cn('rounded-radius-sm focus-ring', className)}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  )
}

/** A pasted key or token: several lines, hidden until asked for. */
const SecretTextarea = React.forwardRef<
  HTMLTextAreaElement,
  React.ComponentPropsWithoutRef<typeof Textarea>
>((props, ref) => {
  const [shown, setShown] = React.useState(false)
  return (
    <div className="relative">
      <Textarea
        {...props}
        ref={ref}
        autoComplete="off"
        spellCheck={false}
        className={cn('pr-11', !shown && 'form-secret')}
      />
      <RevealButton
        shown={shown}
        onToggle={() => setShown(!shown)}
        className="absolute top-space-sm right-space-base text-fg-subtle"
      />
    </div>
  )
})
SecretTextarea.displayName = 'SecretTextarea'

/**
 * 密码输入框组件（带显示/隐藏切换）
 */
const PasswordInput = React.forwardRef<
  HTMLInputElement,
  React.ComponentPropsWithoutRef<typeof Input>
>((props, ref) => {
  const [showPassword, setShowPassword] = React.useState(false)

  return (
    <div className="relative">
      <Input
        {...props}
        ref={ref}
        type={showPassword ? 'text' : 'password'}
        rightIcon={
          <RevealButton
            shown={showPassword}
            onToggle={() => setShowPassword(!showPassword)}
          />
        }
      />
    </div>
  )
})
PasswordInput.displayName = 'PasswordInput'

/**
 * 渲染单个表单字段
 */
const renderField = (
  field: FormFieldConfig,
  control: any,
  formValues: Record<string, any>,
  idPrefix: string,
  requiredMessage: string,
  translateError: (key: string) => string,
  labelClassName?: string,
) => {
  if (field.hidden) return null
  if (!shouldShowField(field.showWhen, formValues)) return null
  const TextareaField = field.secret ? SecretTextarea : Textarea
  const id = `${idPrefix}-${field.name}`
  const labelId = `${id}-label`
  const rules = {
    validate: (value: unknown) => {
      if (field.disabled || !shouldShowField(field.showWhen, formValues))
        return true
      const present =
        typeof value === 'string'
          ? value.trim().length > 0
          : Array.isArray(value)
            ? value.length > 0
            : value != null
      if (field.required && !present) return requiredMessage
      const result = field.validate?.(value) ?? true
      return typeof result === 'string' ? translateError(result) : result
    },
  }

  // 如果有自定义渲染函数
  if (field.render) {
    return (
      <Controller
        key={field.name}
        name={field.name}
        control={control}
        rules={rules}
        defaultValue={field.defaultValue}
        render={({ field: fieldProps, fieldState }) => (
          <div className="space-y-2">
            {field.label && (
              <div className="flex items-center gap-1">
                <Label
                  id={labelId}
                  className={cn('text-sm font-medium text-fg', labelClassName)}
                >
                  {field.label}
                  {field.required && (
                    <span className="ml-1 text-danger-fg">*</span>
                  )}
                </Label>
                {field.tooltip && <FormTooltip tooltip={field.tooltip} />}
              </div>
            )}
            <div role="group" aria-labelledby={labelId}>
              {field.render!(fieldProps)}
            </div>
            {fieldState.error && (
              <p role="alert" className="text-sm text-danger-fg">
                {fieldState.error.message}
              </p>
            )}
          </div>
        )}
      />
    )
  }

  return (
    <Controller
      key={field.name}
      name={field.name}
      control={control}
      rules={rules}
      defaultValue={field.defaultValue ?? ''}
      render={({ field: fieldProps, fieldState }) => (
        <div
          className={cn(
            'space-y-2',
            field.type === FormFieldType.Checkbox && 'form-check-row',
          )}
        >
          {field.label && (
            <div className="flex items-center gap-1">
              <Label
                id={labelId}
                htmlFor={id}
                className={cn('text-sm font-medium text-fg', labelClassName)}
              >
                {field.label}
                {field.required && (
                  <span className="ml-1 text-danger-fg">*</span>
                )}
              </Label>
              {field.tooltip && <FormTooltip tooltip={field.tooltip} />}
            </div>
          )}

          {field.type === FormFieldType.Text && (
            <Input
              {...fieldProps}
              id={id}
              aria-invalid={!!fieldState.error}
              placeholder={field.placeholder}
              disabled={field.disabled}
              error={fieldState.error?.message}
            />
          )}

          {field.type === FormFieldType.Password && (
            <PasswordInput
              {...fieldProps}
              id={id}
              aria-invalid={!!fieldState.error}
              placeholder={field.placeholder}
              disabled={field.disabled}
              error={fieldState.error?.message}
            />
          )}

          {field.type === FormFieldType.Number && (
            <Input
              {...fieldProps}
              id={id}
              aria-invalid={!!fieldState.error}
              type="number"
              step={field.step}
              placeholder={field.placeholder}
              disabled={field.disabled}
              error={fieldState.error?.message}
              onChange={(e) =>
                fieldProps.onChange(
                  e.target.value ? Number(e.target.value) : '',
                )
              }
            />
          )}

          {field.type === FormFieldType.Textarea && (
            <TextareaField
              {...fieldProps}
              id={id}
              aria-invalid={!!fieldState.error}
              placeholder={field.placeholder}
              disabled={field.disabled}
              rows={4}
            />
          )}

          {field.type === FormFieldType.Select && (
            <Select
              value={fieldProps.value}
              onValueChange={fieldProps.onChange}
              disabled={field.disabled}
            >
              <SelectTrigger id={id} aria-labelledby={labelId}>
                <SelectValue placeholder={field.placeholder || 'Select...'} />
              </SelectTrigger>
              <SelectContent>
                {field.options?.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {field.type === FormFieldType.Checkbox && (
            <div className="flex items-center gap-2">
              <Checkbox
                id={id}
                checked={fieldProps.value}
                onCheckedChange={fieldProps.onChange}
                disabled={field.disabled}
              />
            </div>
          )}

          {field.type === FormFieldType.Tag && (
            <div role="group" aria-labelledby={labelId}>
              <TagEditor
                value={fieldProps.value || []}
                disabled={field.disabled}
                onChange={fieldProps.onChange}
                placeholder={field.placeholder}
                splitCommas={field.splitCommas}
              />
            </div>
          )}

          {field.type === FormFieldType.Segmented && (
            <div
              role="group"
              aria-labelledby={labelId}
              className="flex gap-1 rounded-lg bg-sunken p-1"
            >
              {field.options?.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={fieldProps.value === option.value}
                  onClick={() => fieldProps.onChange(option.value)}
                  className={cn(
                    'flex-1 rounded-md px-3 py-1.5 text-sm transition-colors',
                    fieldProps.value === option.value
                      ? 'bg-surface text-fg shadow-xs'
                      : 'text-fg-muted hover:text-fg',
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          )}
          {fieldState.error &&
            ![
              FormFieldType.Text,
              FormFieldType.Password,
              FormFieldType.Number,
            ].includes(field.type) && (
              <p role="alert" className="text-sm text-danger-fg">
                {fieldState.error.message}
              </p>
            )}
        </div>
      )}
    />
  )
}

/**
 * DynamicForm Root 组件
 */
function DynamicFormRoot<T extends FieldValues>({
  id,
  fields = [],
  sections = [],
  onSubmit,
  defaultValues,
  children,
  className,
  labelClassName,
}: DynamicFormRootProps<T>) {
  const { t } = useTranslation()
  const idPrefix = React.useId()
  const form = useForm<T>({
    defaultValues: defaultValues as any,
  })

  const formValues = form.watch()
  const isShown = (field: FormFieldConfig) =>
    !field.hidden && shouldShowField(field.showWhen, formValues)
  const renderFields = (list: FormFieldConfig[]) =>
    list.map((field) =>
      renderField(
        field,
        form.control,
        formValues,
        idPrefix,
        t('common.required'),
        t,
        labelClassName,
      ),
    )

  return (
    <FormContext.Provider value={form}>
      <form
        id={id}
        onSubmit={form.handleSubmit(onSubmit)}
        className={cn('space-y-4', className)}
      >
        {sections.length ? (
          <div className="form-sections">
            {sections
              .filter((section) => section.fields.some(isShown))
              .map(({ key, id, title, description, fields, footer }) => (
                <fieldset
                  key={key}
                  id={id}
                  aria-labelledby={`${idPrefix}-${key}-title`}
                  className="form-section border-line-subtle"
                >
                  <div className="form-section-head">
                    <h3
                      id={`${idPrefix}-${key}-title`}
                      className="text-sm font-semibold text-fg"
                    >
                      {title}
                    </h3>
                    {description ? (
                      <p className="mt-space-2xs text-xs text-fg-muted">
                        {description}
                      </p>
                    ) : null}
                  </div>
                  <div className="min-w-0 space-y-4">
                    {renderFields(fields)}
                    {footer}
                  </div>
                </fieldset>
              ))}
          </div>
        ) : null}
        {renderFields(fields)}
        {children}
      </form>
    </FormContext.Provider>
  )
}

/**
 * 取消按钮
 */
function CancelButton({
  handleCancel,
  className,
}: {
  handleCancel: () => void
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <Button
      type="button"
      variant="outline"
      onClick={handleCancel}
      className={className}
    >
      {t('common.cancel')}
    </Button>
  )
}

/**
 * 提交按钮
 */
function SavingButton({
  submitLoading,
  buttonText,
  submitFunc,
  className,
}: {
  submitLoading: boolean
  buttonText?: string
  submitFunc?: (values: any) => void
  className?: string
}) {
  const { t } = useTranslation()
  const form = useFormInstance()

  const handleClick = async () => {
    const isValid = await form.trigger()
    if (isValid && submitFunc) {
      submitFunc(form.getValues())
    }
  }

  return (
    <Button
      type="button"
      onClick={handleClick}
      disabled={submitLoading}
      className={className}
    >
      {submitLoading
        ? t('common.processing')
        : buttonText || t('common.confirm')}
    </Button>
  )
}

export const DynamicForm = {
  Root: DynamicFormRoot,
  CancelButton,
  SavingButton,
}

export default DynamicForm
