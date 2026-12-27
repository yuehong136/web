import { toast } from '@/lib/toast'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBuiltinParsers } from '@/hooks/use-builtin-parsers'
import { useDefaultModelRequest } from '@/hooks/use-default-model-request'
import { useCreateKnowledge as useCreateKnowledgeRequest } from '@/hooks/use-knowledge-request'
import type { CreateKBRequest } from '@/types/api'
import { DEFAULT_CREATE_FORM_VALUES } from './constants'
import { getCreateKnowledgeErrorMessage, validateKnowledgeName } from './utils'
import type { CreateKnowledgeFormValues } from './types'

interface UseCreateKnowledgeOptions {
  onCreated?: (knowledgeBaseId: string) => void
}

export const useCreateKnowledge = ({
  onCreated,
}: UseCreateKnowledgeOptions) => {
  const { t } = useTranslation()
  const { createKnowledge } = useCreateKnowledgeRequest()

  const { tenantInfo, builtinEmbedding } = useDefaultModelRequest()
  const parsers = useBuiltinParsers()
  const ownerId = parsers.tenantId ?? tenantInfo?.tenant_id
  const [modelTouched, setModelTouched] = useState(false)
  const [tenantId, setTenantId] = useState(ownerId)
  const [draft, setFormData] = useState<CreateKnowledgeFormValues>(
    DEFAULT_CREATE_FORM_VALUES,
  )
  const [nameError, setNameError] = useState<string | null>(null)
  if (ownerId && ownerId !== tenantId) {
    setTenantId(ownerId)
    if (tenantId) {
      setFormData(DEFAULT_CREATE_FORM_VALUES)
      setModelTouched(false)
      setNameError(null)
    }
  }
  const defaultParser = parsers.available('naive') ? 'naive' : ''
  const formData = useMemo(
    () => ({
      ...draft,
      parser_id: draft.parser_id || defaultParser,
      embd_id:
        draft.embd_id || (!modelTouched ? (tenantInfo?.embd_id ?? '') : ''),
    }),
    [draft, defaultParser, modelTouched, tenantInfo?.embd_id],
  )
  const validParser =
    formData.parseType === 2
      ? parsers.runtimeReady &&
        !!ownerId &&
        /^[0-9a-f]{32}$/.test(formData.pipeline_id)
      : parsers.available(formData.parser_id)
  const [isLoading, setIsLoading] = useState(false)

  const resetForm = useCallback(() => {
    setFormData(DEFAULT_CREATE_FORM_VALUES)
    setModelTouched(false)
    setNameError(null)
  }, [])

  const handleNameChange = useCallback(
    (value: string) => {
      setFormData((prev) => ({ ...prev, name: value }))
      setNameError(value ? validateKnowledgeName(value, t) : null)
    },
    [t],
  )

  const updateField = useCallback(
    <Key extends keyof CreateKnowledgeFormValues>(
      key: Key,
      value: CreateKnowledgeFormValues[Key],
    ) => {
      if (key === 'embd_id') setModelTouched(true)
      setFormData((prev) => ({
        ...prev,
        [key]: value,
        ...(key === 'parseType' && value === 1 ? { pipeline_id: '' } : {}),
      }))
    },
    [],
  )

  const handleModelSelect = useCallback(
    (modelId: string | null) => {
      updateField('embd_id', modelId || '')
    },
    [updateField],
  )

  const submit = useCallback(async () => {
    if (nameError || isLoading) return
    const name = formData.name.trim()
    const error = validateKnowledgeName(name, t)

    if (error) {
      setNameError(error)
      toast.error(t('knowledge.create.validation.title'), {
        description: error,
      })
      return
    }

    if (!formData.embd_id) {
      toast.error(t('knowledge.create.validation.title'), {
        description: t('knowledge.create.validation.embeddingRequired'),
      })
      return
    }

    if (!validParser) return
    try {
      setIsLoading(true)

      const createData: CreateKBRequest = {
        name,
        description: formData.description.trim() || undefined,
        language: formData.language,
        permission: formData.permission,
        embd_id: formData.embd_id,
        ...(formData.parseType === 2
          ? { pipeline_id: formData.pipeline_id }
          : { parser_id: formData.parser_id }),
      }

      const result = await createKnowledge(createData)

      toast.success(t('knowledge.create.success.title'), {
        description: t('knowledge.create.success.message'),
      })

      resetForm()
      onCreated?.(result.kb_id)
    } catch (error) {
      const { duplicate, message } = getCreateKnowledgeErrorMessage(error, t)
      if (duplicate) setNameError(message)
      toast.error(t('knowledge.create.errors.title'), { description: message })
    } finally {
      setIsLoading(false)
    }
  }, [
    createKnowledge,
    formData,
    isLoading,
    nameError,
    onCreated,
    resetForm,
    t,
    validParser,
  ])

  const canSubmit = Boolean(
    formData.name.trim() && formData.embd_id && validParser && !nameError,
  )

  return {
    builtinEmbedding:
      builtinEmbedding && tenantInfo?.embd_id === builtinEmbedding + '@Builtin'
        ? builtinEmbedding
        : undefined,
    tenantId: ownerId,
    canSubmit,
    parsers,
    formData,
    handleModelSelect,
    handleNameChange,
    isLoading,
    nameError,
    resetForm,
    submit,
    t,
    updateField,
  }
}
