import { createTabGuard } from '@/lib/tab-guard'
import { toast } from '@/lib/toast'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBuiltinParsers } from '@/hooks/use-builtin-parsers'
import { useDefaultModelRequest } from '@/hooks/use-default-model-request'
import { useCreateKnowledge as useCreateKnowledgeRequest } from '@/hooks/use-knowledge-request'
import { requestOwner } from '@/lib/request-identity'
import { useAuthStore } from '@/stores/auth'
import type { UploadFile } from '@/components/ui/file-uploader/types'
import type { CreateKBRequest } from '@/types/api'
import { checkFiles, type RejectedFile } from '../uploads/upload-rules'
import { startUploads } from '../uploads/upload-store'
import { emptyForm } from './constants'
import {
  getCreateKnowledgeErrorMessage,
  isNameTaken,
  nameFromFile,
  validateKnowledgeName,
} from './utils'
import type { CreateKnowledgeFormValues } from './types'

/**
 * What goes to the knowledge base being created. A dropped folder can still be
 * being read once that exists, or once the page is gone: its files follow.
 */
interface Batch {
  owner: string
  /** The knowledge base, once there is one. */
  to?: string
  files: File[]
  rejected: RejectedFile[]
}

/** Nothing is sent for whoever has signed out since. */
const send = (
  { owner, to }: Batch,
  files: readonly File[],
  rejected: readonly RejectedFile[],
) => {
  if (!to || !(files.length || rejected.length)) return
  if (requestOwner(useAuthStore.getState()) !== owner) return
  startUploads(
    to,
    files.map((file) => ({ file })),
    { rejected },
  )
}

interface UseCreateKnowledgeOptions {
  /** Opens the new knowledge base. */
  onCreated?: (knowledgeBaseId: string) => void
  /** Submitting found the name missing, too long or taken. */
  onNameRefused?: () => void
}

export const useCreateKnowledge = ({
  onCreated,
  onNameRefused,
}: UseCreateKnowledgeOptions) => {
  const { t } = useTranslation()
  const { createKnowledge } = useCreateKnowledgeRequest()

  const defaults = useDefaultModelRequest()
  const { tenantInfo, builtinEmbedding } = defaults
  const parsers = useBuiltinParsers()
  const ownerId = parsers.tenantId ?? tenantInfo?.tenant_id
  const [modelTouched, setModelTouched] = useState(false)
  const [tenantId, setTenantId] = useState(ownerId)
  const [draft, setFormData] = useState(emptyForm)
  const [nameError, setNameError] = useState<string | null>(null)
  // In memory only, until there is a knowledge base to upload them to.
  const [files, setFiles] = useState<UploadFile[]>([])
  const batch = useRef<Batch | null>(null)
  const [namedByFile, setNamedByFile] = useState(false)
  const resetForm = useCallback(() => {
    setFormData(emptyForm())
    setModelTouched(false)
    setNameError(null)
    setFiles([])
    setNamedByFile(false)
  }, [])
  if (ownerId && ownerId !== tenantId) {
    setTenantId(ownerId)
    if (tenantId) resetForm()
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
  const open = useRef(false)
  useEffect(() => {
    open.current = true
    return () => {
      open.current = false
    }
  }, [])

  /** The first file names a knowledge base that has no name yet. */
  const handleFilesChange = useCallback(
    (next: UploadFile[]) => {
      const sending = batch.current
      if (sending) {
        const late = next.filter((file) => !sending.files.includes(file))
        // The list they were checked against may be gone, but not the batch.
        const { accepted, rejected } = checkFiles(late, [], sending.files)
        sending.files.push(...accepted)
        if (sending.to) {
          // The form that would show and release the previews is done.
          for (const { preview } of late)
            if (preview) URL.revokeObjectURL(preview)
          send(sending, accepted, rejected)
          return
        }
        sending.rejected.push(...rejected)
      }
      setFiles(next)
      if (files.length || !next.length || draft.name.trim()) return
      setFormData((prev) => ({ ...prev, name: nameFromFile(next[0].name) }))
      setNameError(null)
      setNamedByFile(true)
    },
    [draft.name, files.length],
  )

  const handleRejected = useCallback((rejected: RejectedFile[]) => {
    const sending = batch.current
    if (sending?.to) send(sending, [], rejected)
    else sending?.rejected.push(...rejected)
  }, [])

  const handleNameChange = useCallback(
    (value: string) => {
      setNamedByFile(false)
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
    if (isLoading) return
    const name = formData.name.trim()
    const error = validateKnowledgeName(name, t)

    if (error) {
      setNameError(error)
      toast.error(t('knowledge.create.validation.title'), {
        description: error,
      })
      onNameRefused?.()
      return
    }
    // The service has refused this very name.
    if (nameError) {
      onNameRefused?.()
      return
    }

    if (!formData.embd_id) {
      toast.error(t('knowledge.create.validation.title'), {
        description: t('knowledge.create.validation.embeddingRequired'),
      })
      return
    }

    // The button is off, but nothing else keeps a draft without a method back.
    if (!validParser) return

    // The page can be left meanwhile, but the files are nowhere else yet.
    const holdTab = createTabGuard()
    const sending: Batch = {
      owner: requestOwner(useAuthStore.getState()),
      files: [...files],
      rejected: [],
    }
    batch.current = sending
    try {
      holdTab(files.length > 0)
      setIsLoading(true)

      const createData: CreateKBRequest = {
        name,
        ...(parsers.runtime !== 'go' && {
          description: formData.description.trim() || undefined,
        }),
        language: formData.language,
        permission: formData.permission,
        embd_id: formData.embd_id,
        ...(formData.parseType === 2
          ? { pipeline_id: formData.pipeline_id }
          : { parser_id: formData.parser_id }),
      }

      const result = await createKnowledge(createData)

      const show = () => onCreated?.(result.kb_id)
      if (open.current)
        toast.success(t('knowledge.create.success.title'), {
          description:
            result.name === name
              ? t('knowledge.create.success.message')
              : result.name,
        })
      else
        toast.success(
          t('knowledge.create.success.away', { name: result.name }),
          {
            action: {
              label: t('knowledge.create.success.open'),
              onClick: show,
            },
          },
        )

      sending.to = result.kb_id
      send(sending, sending.files, sending.rejected)
      resetForm()
      // Whoever has gone on to something else is not brought back.
      if (open.current) show()
    } catch (error) {
      batch.current = null
      if (isNameTaken(error)) {
        setNameError(t('knowledge.create.errors.nameExists'))
        onNameRefused?.()
      }
      toast.error(t('knowledge.create.errors.title'), {
        description: getCreateKnowledgeErrorMessage(error, t),
      })
    } finally {
      holdTab(false)
      setIsLoading(false)
    }
  }, [
    createKnowledge,
    files,
    formData,
    isLoading,
    nameError,
    onCreated,
    onNameRefused,
    parsers.runtime,
    resetForm,
    t,
    validParser,
  ])

  const canSubmit = Boolean(
    formData.name.trim() && formData.embd_id && validParser && !nameError,
  )

  // A disabled or absent default is different from a request still in flight.
  const defaultModelHint = () => {
    if (defaults.isError) return 'modelDefaultsUnavailable'
    if (defaults.isLoading || !ownerId || tenantInfo?.tenant_id !== ownerId)
      return undefined
    if (!tenantInfo.embd_id)
      return tenantInfo.llm_id
        ? 'missingEmbeddingDefault'
        : 'missingBothDefaults'
    return tenantInfo.llm_id ? undefined : 'missingChatDefault'
  }

  return {
    defaultModelHint: defaultModelHint(),
    retryDefaults: defaults.refetch,
    builtinEmbedding:
      builtinEmbedding && tenantInfo?.embd_id === builtinEmbedding + '@Builtin'
        ? builtinEmbedding
        : undefined,
    tenantId: ownerId,
    canSubmit,
    files,
    parsers,
    formData,
    handleFilesChange,
    handleModelSelect,
    handleNameChange,
    handleRejected,
    isDefaultModel:
      !!formData.embd_id && formData.embd_id === tenantInfo?.embd_id,
    isLoading,
    nameError,
    namedByFile,
    resetForm,
    submit,
    /** Leaving would lose something, which it does not once it is sent. */
    unsaved:
      !isLoading &&
      Boolean(files.length || draft.name.trim() || draft.description.trim()),
    updateField,
  }
}
