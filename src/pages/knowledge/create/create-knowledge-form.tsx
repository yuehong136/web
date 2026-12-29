import { useId, useRef, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ROUTES } from '@/constants'
import { ArrowUpRight, Loader2 } from 'lucide-react'
import { stackedLabelClass } from '@/components/forms/stacked-field'
import { BuiltinParserSelect } from '@/components/knowledge/document-parser/builtin-select'
import { NewDatasetPipelineSelector } from '@/components/knowledge/document-parser/selectors'
import { ModelSelect } from '@/components/models/model-select'
import { embeddingOptions } from '@/components/models/model-select-options'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SegmentedControl } from '@/components/ui/segmented-control'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useLeaveGuard } from '@/hooks/use-leave-guard'
import { useFetchMyLLMs } from '@/hooks/use-llm-request'
import { isBuiltinParser } from '@/types/document-parser'
import { ParseTypeOptions } from '@/types/knowledge-form'
import { LANGUAGE_OPTIONS, PERMISSION_OPTIONS } from './constants'
import { CreateFiles } from './create-files'
import { useCreateKnowledge } from './use-create-knowledge'

/** One field: its name above, and below it a short line where one helps. */
function Field({
  id,
  label,
  required,
  hint,
  error,
  children,
}: {
  /** Of the control; the help has the same with `-hint`. */
  id: string
  label: string
  required?: boolean
  hint?: string
  error?: string | null
  children: ReactNode
}) {
  return (
    <div className="space-y-space-sm">
      <Label htmlFor={id} className={stackedLabelClass}>
        {label}
        {required && (
          <span aria-hidden="true" className="ml-space-2xs text-danger-fg">
            *
          </span>
        )}
      </Label>
      {children}
      {error ? (
        <p
          role="alert"
          id={`${id}-hint`}
          className="text-xs leading-relaxed text-danger-fg"
        >
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs leading-relaxed text-fg-subtle">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

/** Everything a knowledge base starts with: its files, a name and a model. */
export function CreateKnowledgeForm({
  onCancel,
  onCreated,
}: {
  onCancel: () => void
  onCreated: (knowledgeBaseId: string) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const nameInput = useRef<HTMLInputElement>(null)
  const models = useFetchMyLLMs()
  const {
    builtinEmbedding,
    canSubmit,
    defaultModelHint,
    retryDefaults,
    files,
    formData,
    handleFilesChange,
    handleModelSelect,
    handleNameChange,
    handleRejected,
    isDefaultModel,
    isLoading,
    nameError,
    namedByFile,
    parsers,
    submit,
    tenantId,
    unsaved,
    updateField,
  } = useCreateKnowledge({
    onCreated,
    onNameRefused: () => nameInput.current?.focus(),
  })
  const leaving = useLeaveGuard(unsaved)
  const label = (field: string) => t(`knowledge.create.fields.${field}`)
  const nameHint = namedByFile ? label('nameFromFile') : undefined
  const parseMode = t('knowledge.settings.fields.parseType')
  const modelNotice = !models.isLoading && !models.isError && defaultModelHint
  const modelAction = 'min-h-0 gap-space-2xs p-0 align-baseline text-xs'

  return (
    <form
      className="space-y-space-lg"
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        void submit()
      }}
    >
      <CreateFiles
        files={files}
        onChange={handleFilesChange}
        onRejected={handleRejected}
        disabled={isLoading}
      />

      <Field
        id={`${id}-name`}
        label={label('name')}
        required
        error={nameError}
        hint={nameHint}
      >
        {/* Read only while saving, so that a refused name can be focused. */}
        <Input
          ref={nameInput}
          id={`${id}-name`}
          required
          readOnly={isLoading}
          variant={nameError ? 'destructive' : 'default'}
          aria-invalid={!!nameError}
          aria-describedby={
            nameError || nameHint ? `${id}-name-hint` : undefined
          }
          onChange={(event) => handleNameChange(event.target.value)}
          placeholder={label('namePlaceholder')}
          value={formData.name}
        />
      </Field>

      {parsers.runtime === 'go' ? (
        <p className="text-xs text-fg-muted">
          {label('descriptionAfterCreate')}
        </p>
      ) : (
        parsers.runtimeReady && (
          <Field id={`${id}-description`} label={label('description')}>
            <Textarea
              id={`${id}-description`}
              disabled={isLoading}
              onChange={(event) =>
                updateField('description', event.target.value)
              }
              placeholder={label('descriptionPlaceholder')}
              rows={2}
              value={formData.description}
            />
          </Field>
        )
      )}

      <Field
        id={`${id}-language`}
        label={label('language')}
        hint={label('languageHint')}
      >
        <Select
          disabled={isLoading}
          onValueChange={(value) => updateField('language', value)}
          placeholder={label('languagePlaceholder')}
          value={formData.language}
        >
          <SelectTrigger
            id={`${id}-language`}
            aria-label={label('language')}
            aria-describedby={`${id}-language-hint`}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LANGUAGE_OPTIONS.map((value) => (
              <SelectItem key={value} value={value}>
                {t(`knowledge.create.options.language.${value}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <Field
        id={`${id}-model`}
        label={label('embeddingModel')}
        required
        hint={label(
          isDefaultModel ? 'embeddingModelDefaultHint' : 'embeddingModelHint',
        )}
      >
        <ModelSelect
          {...embeddingOptions(models.myLLMs, builtinEmbedding)}
          id={`${id}-model`}
          ariaLabel={label('embeddingModel')}
          aria-describedby={
            modelNotice ? `${id}-model-hint ${id}-defaults` : `${id}-model-hint`
          }
          value={formData.embd_id}
          onChange={(value) => handleModelSelect(value || null)}
          loading={models.isLoading}
          error={models.isError}
          onRetry={models.refetch}
          disabled={isLoading}
          placeholder={label('embeddingModelPlaceholder')}
        />
        {modelNotice && (
          <output
            id={`${id}-defaults`}
            className="block text-xs leading-relaxed text-fg-muted"
          >
            {label(modelNotice)}{' '}
            {modelNotice === 'modelDefaultsUnavailable' ? (
              <Button
                type="button"
                variant="link"
                className={modelAction}
                onClick={() => void retryDefaults()}
              >
                {t('knowledge.common.retry')}
              </Button>
            ) : (
              <Button asChild variant="link" className={modelAction}>
                <Link
                  to={ROUTES.SETTINGS_MODEL_PROVIDERS}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {label('manageModelDefaults')}
                  <ArrowUpRight aria-hidden="true" className="size-icon-xs" />
                </Link>
              </Button>
            )}
          </output>
        )}
      </Field>

      <Field id={`${id}-mode`} label={parseMode}>
        <SegmentedControl
          id={`${id}-mode`}
          aria-label={parseMode}
          disabled={isLoading || !tenantId}
          value={String(formData.parseType)}
          onValueChange={(value) =>
            updateField('parseType', value === '2' ? 2 : 1)
          }
          options={ParseTypeOptions.map(({ value }) => ({
            value: String(value),
            label: t(
              `knowledge.settings.options.parseType.${
                value === 1 ? 'builtin' : 'manual'
              }`,
            ),
          }))}
        />
      </Field>

      {formData.parseType === 1 ? (
        <Field
          id={`${id}-parser`}
          label={t('knowledge.settings.fields.chunkMethod')}
          required
          hint={
            isBuiltinParser(formData.parser_id)
              ? t(`knowledge.settings.parsers.${formData.parser_id}.cut`)
              : undefined
          }
        >
          <BuiltinParserSelect
            id={`${id}-parser`}
            aria-describedby={`${id}-parser-hint`}
            catalog={parsers}
            value={formData.parser_id}
            onChange={(value) => updateField('parser_id', value)}
            disabled={isLoading}
          />
        </Field>
      ) : (
        <Field
          id={`${id}-parser`}
          label={t('knowledge.settings.fields.pipeline')}
          required
          hint={t('knowledge.settings.fields.pipelineTooltip')}
        >
          <NewDatasetPipelineSelector
            id={`${id}-parser`}
            aria-describedby={`${id}-parser-hint`}
            tenantId={tenantId ?? ''}
            value={formData.pipeline_id}
            onChange={(value) => updateField('pipeline_id', value)}
            disabled={isLoading || !tenantId}
          />
        </Field>
      )}

      <Field
        id={`${id}-permission`}
        label={label('permission')}
        hint={t('knowledge.settings.fields.permissionHint')}
      >
        <SegmentedControl
          id={`${id}-permission`}
          aria-label={label('permission')}
          aria-describedby={`${id}-permission-hint`}
          disabled={isLoading}
          value={formData.permission}
          onValueChange={(value) => updateField('permission', value)}
          options={PERMISSION_OPTIONS.map((value) => ({
            value,
            label: t(`knowledge.create.options.permission.${value}`),
          }))}
        />
      </Field>

      <div className="flex flex-wrap items-center justify-end gap-space-sm border-t border-line-subtle pt-space-md">
        <Button
          type="button"
          variant="outline"
          disabled={isLoading}
          onClick={onCancel}
        >
          {t('knowledge.common.cancel')}
        </Button>
        <Button type="submit" disabled={!canSubmit || isLoading}>
          {isLoading && (
            <Loader2
              aria-hidden="true"
              className="animate-spin motion-reduce:animate-none"
            />
          )}
          {isLoading
            ? t('knowledge.create.actions.creating')
            : files.length
              ? t('knowledge.create.actions.createAndUpload', {
                  count: files.length,
                })
              : t('knowledge.create.actions.submit')}
        </Button>
      </div>
      <ConfirmDialog
        open={leaving.held}
        onOpenChange={(open) => {
          if (!open) leaving.stay()
        }}
        title={t('knowledge.create.leave.title')}
        description={t('knowledge.create.leave.description')}
        cancelLabel={t('knowledge.create.leave.stay')}
        confirmLabel={t('knowledge.create.leave.confirm')}
        variant="destructive"
        onConfirm={leaving.leave}
      />
    </form>
  )
}
