import { createTabGuard } from '@/lib/tab-guard'
import { toast } from '@/lib/toast'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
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

  const { tenantInfo } = useDefaultModelRequest()
  const [modelTouched, setModelTouched] = useState(false)
  const [tenantId, setTenantId] = useState(tenantInfo?.tenant_id)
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
  if (tenantInfo?.tenant_id && tenantInfo.tenant_id !== tenantId) {
    setTenantId(tenantInfo.tenant_id)
    if (tenantId) resetForm()
  }
  const formData = useMemo(
    () => ({
      ...draft,
      embd_id:
        draft.embd_id || (!modelTouched ? (tenantInfo?.embd_id ?? '') : ''),
    }),
    [draft, modelTouched, tenantInfo?.embd_id],
  )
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
      setFormData((prev) => ({ ...prev, [key]: value }))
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

    if (!formData.embd_id) {
      toast.error(t('knowledge.create.validation.title'), {
        description: t('knowledge.create.validation.embeddingRequired'),
      })
      return
    }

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
        description: formData.description.trim() || undefined,
        language: formData.language,
        permission: formData.permission,
        embd_id: formData.embd_id,
        parser_id: 'naive',
      }

      const result = await createKnowledge(createData)

      const show = () => onCreated?.(result.kb_id)
      if (open.current)
        toast.success(t('knowledge.create.success.title'), {
          description: t('knowledge.create.success.message'),
        })
      else
        toast.success(t('knowledge.create.success.away', { name }), {
          action: { label: t('knowledge.create.success.open'), onClick: show },
        })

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
  }, [createKnowledge, files, formData, onCreated, onNameRefused, resetForm, t])

  const canSubmit = Boolean(
    formData.name.trim() && formData.embd_id && !nameError,
  )

  return {
    canSubmit,
    files,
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
