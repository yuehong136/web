import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/lib/toast'
import { TaskStatus } from '../constants'
import type { ReparseOptions } from '@/api/knowledge-document-ingest'
import { DocumentCreationMode } from '@/api/knowledge-rest'
import { useConsumedSearchFlag } from '@/hooks/use-consumed-search-flag'
import { useDocumentParserModal } from '@/hooks/use-document-parser-modal'
import type { Document, KnowledgeBase, MetadataDefinition } from '@/types/api'
import type { DocumentListState } from '../types'
import type { useDocumentActions } from './use-document-actions'

type DocumentActions = ReturnType<typeof useDocumentActions>

interface UseDocumentPageModalsProps {
  datasetId: string
  currentKnowledgeBase: KnowledgeBase | null
  listState: DocumentListState
  actions: DocumentActions
  /** Called with the ids a confirmed delete removed. */
  onDeleted?: (ids: string[]) => void
}

export function useDocumentPageModals({
  datasetId,
  currentKnowledgeBase,
  listState,
  actions,
  onDeleted,
}: UseDocumentPageModalsProps) {
  // `?import=1` (new base, list row "add documents") opens the upload dialog.
  const [uploadModalOpen, setUploadModalOpen] = useConsumedSearchFlag(
    'import',
    '1',
  )
  const [createMode, setCreateMode] = useState<
    DocumentCreationMode.WEB | DocumentCreationMode.EMPTY | null
  >(null)
  const [renameModalOpen, setRenameModalOpen] = useState(false)
  const [renamingDoc, setRenamingDoc] = useState<Document | null>(null)
  const [newDocName, setNewDocName] = useState('')
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [deletingDocId, setDeletingDocId] = useState('')
  const { t } = useTranslation()
  const [bulkDelete, setBulkDelete] = useState<{
    ids: string[]
    skipped: number
  } | null>(null)
  const deletePending = useRef(false)
  const [isBulkDeleting, setIsBulkDeleting] = useState(false)
  const [reparseModalOpen, setReparseModalOpen] = useState(false)
  const [reparsingDocs, setReparsingDocs] = useState<Document[]>([])
  const [isReparsing, setIsReparsing] = useState(false)
  const [reparseOptions, setReparseOptions] = useState<ReparseOptions>({
    deleteChunks: true,
    applyMetadataSettings: true,
  })
  const ownerRef = useRef({ active: false, session: 0, busy: false })
  useLayoutEffect(() => {
    const owner = { active: true, session: 0, busy: false }
    ownerRef.current = owner
    return () => {
      owner.active = false
    }
  }, [datasetId])
  const [metadataModalOpen, setMetadataModalOpen] = useState(false)
  const [docMetadataModalOpen, setDocMetadataModalOpen] = useState(false)
  const [editingDocMeta, setEditingDocMeta] = useState<Document | null>(null)
  const parserModal = useDocumentParserModal(datasetId)
  const chunkMethodModalOpen = parserModal.open
  const editingParserDoc = parserModal.document
  const isUpdatingParser = parserModal.busy
  const [singleFileMetadataModalOpen, setSingleFileMetadataModalOpen] =
    useState(false)
  const [singleFileMetadataDoc, setSingleFileMetadataDoc] =
    useState<Document | null>(null)
  const [savedMetadataSettings, setSavedMetadataSettings] =
    useState<MetadataDefinition>()

  const needsParseConfirmation = useCallback(
    (docs: Document[]) => {
      const hasChunks = docs.some((doc) => (doc.chunk_num || 0) > 0)
      const hasMetadataEnabled =
        currentKnowledgeBase?.enable_metadata === true ||
        currentKnowledgeBase?.parser_config?.enable_metadata === true
      return hasChunks || hasMetadataEnabled
    },
    [currentKnowledgeBase],
  )

  const openReparse = useCallback(
    (docs: Document[]) => {
      const owner = ownerRef.current
      if (
        !owner.active ||
        owner.busy ||
        actions.isOperationBusy() ||
        !docs.length
      )
        return
      owner.session += 1
      setReparsingDocs([...docs])
      setReparseOptions({ deleteChunks: true, applyMetadataSettings: true })
      setReparseModalOpen(true)
    },
    [actions],
  )

  const closeReparse = useCallback(() => {
    const owner = ownerRef.current
    if (owner.busy) return
    owner.session += 1
    setReparseModalOpen(false)
    setReparsingDocs([])
  }, [])

  const handleStartParse = useCallback(
    (doc: Document) => {
      if (needsParseConfirmation([doc])) openReparse([doc])
      else void actions.handleStartParse([doc.id])
    },
    [needsParseConfirmation, openReparse, actions],
  )

  const handleBatchStartParse = useCallback(() => {
    const docs = listState.selectedDocuments
    if (needsParseConfirmation(docs)) openReparse(docs)
    else void actions.handleStartParse(docs.map((doc) => doc.id))
  }, [
    needsParseConfirmation,
    openReparse,
    actions,
    listState.selectedDocuments,
  ])

  const handleConfirmParse = useCallback(
    async (options: ReparseOptions) => {
      const owner = ownerRef.current
      if (!owner.active || owner.busy || !reparsingDocs.length) return
      const session = owner.session
      const documents = [...reparsingDocs]
      owner.busy = true
      setIsReparsing(true)
      setReparseOptions({ ...options })
      try {
        const outcome = await actions.handleStartParse(
          documents.map((doc) => doc.id),
          options,
        )
        if (!owner.active || owner.session !== session || !outcome) return
        if (outcome.complete) {
          setReparseModalOpen(false)
          setReparsingDocs([])
        } else {
          setReparsingDocs(
            documents.filter((doc) => outcome.failedIds.includes(doc.id)),
          )
        }
      } finally {
        owner.busy = false
        if (owner.active && owner.session === session) setIsReparsing(false)
      }
    },
    [reparsingDocs, actions],
  )

  const openRenameModal = useCallback((doc: Document) => {
    setRenamingDoc(doc)
    setNewDocName(doc.name)
    setRenameModalOpen(true)
  }, [])

  const handleRename = useCallback(async () => {
    if (!renamingDoc || !newDocName) return
    await actions.handleRename(renamingDoc.id, newDocName)
    setRenameModalOpen(false)
    setRenamingDoc(null)
    setNewDocName('')
  }, [renamingDoc, newDocName, actions])

  const requestDelete = useCallback((doc: Document) => {
    setDeletingDocId(doc.id)
    setDeleteConfirmOpen(true)
  }, [])

  const handleDelete = useCallback(async () => {
    if (!deletingDocId) return
    if (!(await actions.handleDelete([deletingDocId]))) return
    onDeleted?.([deletingDocId])
    setDeleteConfirmOpen(false)
    setDeletingDocId('')
  }, [deletingDocId, actions, onDeleted])

  const deletable = useCallback(
    (candidates?: string[]) => {
      const allowed = candidates && new Set(candidates)
      return listState.selectedDocuments
        .filter(
          ({ id, run }) =>
            (!allowed || allowed.has(id)) &&
            run !== TaskStatus.RUNNING &&
            run !== TaskStatus.SCHEDULE,
        )
        .map(({ id }) => id)
    },
    [listState.selectedDocuments],
  )

  const handleBulkDelete = useCallback(() => {
    if (deletePending.current || !listState.selectedDocuments.length) return
    const ids = deletable()
    if (!ids.length) {
      toast.warning(t('knowledge.documents.bulkDeleteProcessing'))
      return
    }
    setBulkDelete({
      ids,
      skipped: listState.selectedDocuments.length - ids.length,
    })
  }, [deletable, listState.selectedDocuments.length, t])

  const cancelBulkDelete = useCallback(() => {
    if (!deletePending.current) setBulkDelete(null)
  }, [])

  const confirmBulkDelete = useCallback(async () => {
    if (!bulkDelete || deletePending.current) return
    // A poll can change the rows under an open confirmation. Never add a
    // newly eligible document or submit a different count without review.
    const ids = deletable(bulkDelete.ids)
    if (!ids.length) {
      setBulkDelete(null)
      if (listState.selectedDocuments.length)
        toast.warning(t('knowledge.documents.bulkDeleteProcessing'))
      return
    }
    if (ids.length !== bulkDelete.ids.length) {
      setBulkDelete({
        ids,
        skipped: listState.selectedDocuments.length - ids.length,
      })
      return
    }
    deletePending.current = true
    setIsBulkDeleting(true)
    try {
      if (!(await actions.handleDelete(ids))) return
      onDeleted?.(ids)
      setBulkDelete(null)
    } finally {
      deletePending.current = false
      setIsBulkDeleting(false)
    }
  }, [
    actions,
    bulkDelete,
    deletable,
    listState.selectedDocuments.length,
    onDeleted,
    t,
  ])

  const handleShowChunkMethodModal = useCallback(
    (doc: Document) => {
      setSavedMetadataSettings(undefined)
      parserModal.show(doc)
    },
    [parserModal],
  )

  const handleSingleFileMetadataSaved = useCallback(
    (settings?: MetadataDefinition) => {
      if (settings !== undefined) setSavedMetadataSettings(settings)
      listState.refetch()
    },
    [listState],
  )

  const handleShowSingleFileMetadataSettings = useCallback((doc: Document) => {
    setSingleFileMetadataDoc(doc)
    setSingleFileMetadataModalOpen(true)
  }, [])

  const handleShowDocumentMetadata = useCallback((doc: Document) => {
    setEditingDocMeta(doc)
    setDocMetadataModalOpen(true)
  }, [])

  const handleChunkMethodSubmit = parserModal.submit

  return {
    uploadModalOpen,
    setUploadModalOpen,
    createMode,
    setCreateMode,
    renameModalOpen,
    setRenameModalOpen,
    newDocName,
    setNewDocName,
    deleteConfirmOpen,
    setDeleteConfirmOpen,
    reparseModalOpen,
    setReparseModalOpen,
    reparsingDocs,
    setReparsingDocs,
    isReparsing,
    reparseOptions,
    setReparseOptions,
    closeReparse,
    metadataModalOpen,
    setMetadataModalOpen,
    docMetadataModalOpen,
    setDocMetadataModalOpen,
    editingDocMeta,
    setEditingDocMeta,
    closeChunkMethodModal: parserModal.close,
    parserModalSession: parserModal.session,
    parserModalActorKey: parserModal.actorKey,
    parserModalErrorKey: parserModal.errorKey,
    chunkMethodModalOpen,
    editingParserDoc,
    singleFileMetadataModalOpen,
    setSingleFileMetadataModalOpen,
    singleFileMetadataDoc,
    setSingleFileMetadataDoc,
    savedMetadataSettings,
    isUpdatingParser,
    handleStartParse,
    handleBatchStartParse,
    handleConfirmParse,
    openRenameModal,
    handleRename,
    requestDelete,
    handleDelete,
    handleBulkDelete,
    bulkDeleteIds: bulkDelete?.ids ?? null,
    bulkDeleteSkipped: bulkDelete?.skipped ?? 0,
    isBulkDeleting,
    cancelBulkDelete,
    confirmBulkDelete,
    handleShowDocumentMetadata,
    handleShowChunkMethodModal,
    handleShowSingleFileMetadataSettings,
    handleSingleFileMetadataSaved,
    handleChunkMethodSubmit,
  }
}
