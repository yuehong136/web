import {
  useId,
  useRef,
  useEffect,
  useMemo,
  type FC,
  type FormEvent,
  type ReactNode,
} from 'react'
import { ArrowRight, Loader2, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  DocumentPipelineSelector,
  ParserModeSelector,
} from '@/components/knowledge/document-parser/selectors'
import { useDocumentParserActor } from '@/hooks/use-document-parser-actor'
import { BuiltinParserSelect } from '@/components/knowledge/document-parser/builtin-select'
import { FormTooltip } from '@/components/ui/tooltip'
import { EmbeddingModelSelector } from '@/components/knowledge/EmbeddingModelSelector'
import { cn } from '@/lib/utils'
import { useFetchMyLLMs } from '@/hooks/use-llm-request'
import { LANGUAGE_OPTIONS, PERMISSION_OPTIONS } from './constants'
import { useCreateKnowledge } from './use-create-knowledge'
import type { KnowledgePermission } from './types'

interface CreateKnowledgeFormProps {
  bodyClassName?: string
  footerClassName?: string
  onCancel: () => void
  onCreated?: (knowledgeBaseId: string) => void
  onSubmittingChange?: (isSubmitting: boolean) => void
  submitLabel?: ReactNode
}

export const CreateKnowledgeForm: FC<CreateKnowledgeFormProps> = ({
  bodyClassName,
  footerClassName,
  onCancel,
  onCreated,
  onSubmittingChange,
  submitLabel,
}) => {
  const { t } = useTranslation()
  const id = useId()
  const actor = useDocumentParserActor()
  const nameInput = useRef<HTMLInputElement>(null)
  const {
    myLLMs: modelProviders,
    isLoading: isLoadingModels,
    isError: modelsFailed,
    refetch: retryModels,
  } = useFetchMyLLMs()
  const {
    builtinEmbedding,
    canSubmit,
    parsers,
    tenantId,
    formData,
    handleModelSelect,
    handleNameChange,
    isLoading,
    nameError,
    submit,
    updateField,
  } = useCreateKnowledge({ onCreated })

  useEffect(() => {
    onSubmittingChange?.(isLoading)
  }, [isLoading, onSubmittingChange])

  useEffect(() => {
    if (nameError && !isLoading) nameInput.current?.focus()
  }, [nameError, isLoading])

  const languageOptions = useMemo(
    () =>
      LANGUAGE_OPTIONS.map((value) => ({
        value,
        label: t(`knowledge.create.options.language.${value}`),
      })),
    [t],
  )

  const permissionOptions = useMemo(
    () =>
      PERMISSION_OPTIONS.map((value) => ({
        value,
        label: t(`knowledge.create.options.permission.${value}`),
      })),
    [t],
  )

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void submit()
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className={cn('space-y-space-lg p-space-lg', bodyClassName)}>
        <div className="space-y-space-xs">
          <div className="flex items-center gap-space-xs">
            <Label
              htmlFor={id + '-name'}
              className="text-sm font-medium text-fg"
            >
              {t('knowledge.create.fields.name')}
              <span aria-hidden="true" className="ml-space-2xs text-danger-fg">
                *
              </span>
            </Label>
            <FormTooltip tooltip={t('knowledge.create.fields.nameTooltip')} />
          </div>
          <Input
            ref={nameInput}
            id={id + '-name'}
            required
            aria-describedby={nameError ? id + '-error' : id + '-rule'}
            variant={nameError ? 'destructive' : 'default'}
            aria-invalid={!!nameError}
            disabled={isLoading}
            onChange={(event) => handleNameChange(event.target.value)}
            placeholder={t('knowledge.create.fields.namePlaceholder')}
            value={formData.name}
          />
          {nameError ? (
            <p
              role="alert"
              id={id + '-error'}
              className="text-xs text-danger-fg"
            >
              {nameError}
            </p>
          ) : null}
          <p id={id + '-rule'} className="text-xs text-fg-subtle">
            {t('knowledge.create.fields.nameRule')}
          </p>
        </div>

        <div className="space-y-space-xs">
          <div className="flex items-center gap-space-xs">
            <Label
              htmlFor={id + '-description'}
              className="text-sm font-medium text-fg"
            >
              {t('knowledge.create.fields.description')}
            </Label>
            <FormTooltip
              tooltip={t('knowledge.create.fields.descriptionTooltip')}
            />
          </div>
          <Textarea
            id={id + '-description'}
            disabled={isLoading}
            onChange={(event) => updateField('description', event.target.value)}
            placeholder={t('knowledge.create.fields.descriptionPlaceholder')}
            rows={3}
            value={formData.description}
          />
        </div>

        <div className="space-y-space-xs">
          <div className="flex items-center gap-space-xs">
            <Label
              htmlFor={id + '-language'}
              className="text-sm font-medium text-fg"
            >
              {t('knowledge.create.fields.language')}
            </Label>
            <FormTooltip
              tooltip={t('knowledge.create.fields.languageTooltip')}
            />
          </div>
          <Select
            disabled={isLoading}
            onValueChange={(value) => updateField('language', value)}
            placeholder={t('knowledge.create.fields.languagePlaceholder')}
            value={formData.language}
          >
            <SelectTrigger
              id={id + '-language'}
              aria-label={t('knowledge.create.fields.language')}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {languageOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <EmbeddingModelSelector
          isLoadingModels={isLoadingModels}
          error={modelsFailed ? t('common.modelPicker.loadFailed') : undefined}
          onRetry={retryModels}
          modelProviders={modelProviders}
          builtinEmbedding={builtinEmbedding}
          onSelect={handleModelSelect}
          selectedModelId={formData.embd_id || null}
        />

        <div className="space-y-space-xs">
          <div className="flex items-center gap-space-xs">
            <Label
              htmlFor={id + '-permission'}
              className="text-sm font-medium text-fg"
            >
              {t('knowledge.create.fields.permission')}
            </Label>
            <FormTooltip
              tooltip={t('knowledge.create.fields.permissionTooltip')}
            />
          </div>
          <Select
            disabled={isLoading}
            onValueChange={(value) =>
              updateField('permission', value as KnowledgePermission)
            }
            placeholder={t('knowledge.create.fields.permissionPlaceholder')}
            value={formData.permission}
          >
            <SelectTrigger
              id={id + '-permission'}
              aria-label={t('knowledge.create.fields.permission')}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {permissionOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-space-xs">
          <ParserModeSelector
            value={formData.parseType}
            onChange={(value) => updateField('parseType', value)}
            disabled={isLoading || !tenantId}
          />
          <Label htmlFor={id + '-parser'}>
            {formData.parseType === 1
              ? t('knowledge.settings.fields.chunkMethod')
              : t('knowledge.settings.fields.pipeline')}
          </Label>
          {formData.parseType === 1 ? (
            <BuiltinParserSelect
              id={id + '-parser'}
              catalog={parsers}
              value={formData.parser_id}
              disabled={isLoading}
              onChange={(value) => updateField('parser_id', value)}
            />
          ) : (
            <DocumentPipelineSelector
              id={id + '-parser'}
              datasetId="create"
              actorKey={actor.key}
              tenantId={tenantId ?? ''}
              value={formData.pipeline_id}
              disabled={isLoading || !tenantId}
              onChange={(value) => updateField('pipeline_id', value)}
              showChangeHint={false}
            />
          )}
        </div>

        <div className="flex items-start gap-space-sm rounded-radius-xl bg-info-soft p-space-base">
          <Sparkles
            className="size-icon-sm shrink-0 text-info-fg"
            aria-hidden="true"
          />
          <div className="space-y-space-2xs">
            <p className="text-sm font-medium text-fg">
              {t('knowledge.create.tip.title')}
            </p>
            <p className="text-sm leading-relaxed text-fg-muted">
              {t('knowledge.create.tip.description')}
            </p>
          </div>
        </div>
      </div>

      <div
        className={cn(
          'flex flex-wrap items-center justify-end gap-space-sm border-t border-line bg-sunken px-space-lg py-space-base',
          footerClassName,
        )}
      >
        <Button
          disabled={isLoading}
          onClick={onCancel}
          type="button"
          variant="outline"
        >
          {t('knowledge.common.cancel')}
        </Button>
        <Button
          className="gap-space-xs"
          disabled={!canSubmit || isLoading}
          type="submit"
        >
          {isLoading ? (
            <>
              <Loader2
                className="size-icon-sm animate-spin"
                aria-hidden="true"
              />
              {t('knowledge.create.actions.creating')}
            </>
          ) : (
            <>
              {submitLabel ?? t('knowledge.create.actions.submit')}
              <ArrowRight className="size-icon-sm" aria-hidden="true" />
            </>
          )}
        </Button>
      </div>
    </form>
  )
}
