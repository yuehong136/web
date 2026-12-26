import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { APIError } from '@/api/client'
import { knowledgeAPI } from '@/api/knowledge'
import { toast } from '@/lib/toast'
import type { ChunkData } from '../types'
import { useChunkActions } from './use-chunk-actions'
import { useChunkAddForm } from './use-chunk-add-form'
import { useChunkEditForm } from './use-chunk-edit-form'
import { useChunkGone } from './use-chunk-gone'
import { useChunkListState } from './use-chunk-list-state'
import { useChunkMetaForm } from './use-chunk-meta-form'
import { useChunkSelection } from './use-chunk-selection'

interface UseDocumentChunksControllerOptions {
  onSelectChunk?: () => void
  onStartEdit?: () => void
}

type Operation =
  | 'loadEdit'
  | 'create'
  | 'save'
  | 'toggle'
  | 'bulkSwitch'
  | 'delete'
  | 'metadata'

export const useDocumentChunksController = (
  options: UseDocumentChunksControllerOptions = {},
) => {
  const { t } = useTranslation()
  const { onSelectChunk, onStartEdit } = options
  const list = useChunkListState()
  const ownerKey = `${list.kbId}:${list.docId}`
  const selection = useChunkSelection(ownerKey)
  const addForm = useChunkAddForm(ownerKey)
  const editForm = useChunkEditForm(ownerKey)
  const metaForm = useChunkMetaForm(ownerKey)
  const clearSelection = selection.clear
  const selectChunk = editForm.selectChunk
  const startEdit = editForm.startEdit
  const resetEditForm = editForm.reset
  const selectedChunkId = editForm.selectedChunk?.chunk_id
  const actions = useChunkActions({
    kbId: list.kbId,
    docId: list.docId,
    onMutationSuccess: list.delayedRefetchChunkList,
  })

  const [currentScope, setCurrentScope] = useState({ ownerKey, generation: 0 })
  if (currentScope.ownerKey !== ownerKey) {
    setCurrentScope({ ownerKey, generation: currentScope.generation + 1 })
  }
  const scope = useRef<typeof currentScope | null>(currentScope)
  const creationError = useRef<string | number | undefined>(undefined)
  const dismissCreationError = useCallback(() => {
    if (creationError.current === undefined) return
    toast.dismiss(creationError.current)
    creationError.current = undefined
  }, [])
  useLayoutEffect(() => {
    scope.current = currentScope
    return () => {
      scope.current = null
      dismissCreationError()
    }
  }, [currentScope, dismissCreationError])
  const generation = currentScope.generation
  const locks = useRef(new Map<Operation, number>())
  const [pendingOperations, setPendingOperations] = useState<{
    generation: number
    operations: Operation[]
  }>({ generation, operations: [] })

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [deletingChunkId, setDeletingChunkId] = useState('')
  const [deleteSelectedConfirmOpen, setDeleteSelectedConfirmOpen] =
    useState(false)
  // A repeated add can return the same content-based ID. Each receipt starts
  // a new highlight window, independent of selection and the source preview.
  const [created, setCreated] = useState<{ id: string; text: string } | null>(
    null,
  )
  useEffect(() => {
    if (!created) return
    const timer = setTimeout(() => setCreated(null), 3000)
    return () => clearTimeout(timer)
  }, [created])
  const [previousOwner, setPreviousOwner] = useState(ownerKey)
  if (previousOwner !== ownerKey) {
    setPreviousOwner(ownerKey)
    setCreated(null)
    setDeleteConfirmOpen(false)
    setDeletingChunkId('')
    setDeleteSelectedConfirmOpen(false)
  }
  const [previewImage, setPreviewImage] = useState<{
    ownerKey: string
    imageId: string | null
  } | null>(null)
  const previewImageId =
    previewImage && previewImage.ownerKey === `${list.kbId}:${list.docId}`
      ? previewImage.imageId
      : null
  const setPreviewImageId = useCallback(
    (imageId: string | null) => {
      setPreviewImage({ ownerKey: `${list.kbId}:${list.docId}`, imageId })
    },
    [list.kbId, list.docId],
  )

  const interactionSnapshot = {
    loadEdit: JSON.stringify([
      list.page,
      list.pageSize,
      list.filterStatus,
      list.searchKeyword,
      list.debouncedSearchKeyword,
      editForm.session,
    ]),
    create: addForm.session,
    save: editForm.session,
    metadata: metaForm.session,
    selectedIds: selection.selectedChunkIds.join('\0'),
    deletingChunkId,
  }
  const interaction = useRef(interactionSnapshot)
  useLayoutEffect(() => {
    interaction.current = interactionSnapshot
  })
  const pending = Object.fromEntries(
    (
      [
        'loadEdit',
        'create',
        'save',
        'toggle',
        'bulkSwitch',
        'delete',
        'metadata',
      ] as const
    ).map((operation) => [
      operation,
      pendingOperations.generation === generation &&
        pendingOperations.operations.includes(operation),
    ]),
  ) as Record<Operation, boolean>

  const runOperation = useCallback(
    async (
      operation: Operation,
      errorKey: string,
      work: (isCurrent: () => boolean) => Promise<void>,
    ): Promise<boolean> => {
      if (
        !list.kbId ||
        !list.docId ||
        !list.docInfo ||
        list.loading ||
        list.error ||
        list.isPlaceholderData
      )
        return false
      if (locks.current.get(operation) === generation) return false
      locks.current.set(operation, generation)
      const operationSession = interaction.current
      const isCurrent = () => {
        if (scope.current?.generation !== generation) return false
        if (
          operation === 'loadEdit' ||
          operation === 'create' ||
          operation === 'save' ||
          operation === 'metadata'
        ) {
          return interaction.current[operation] === operationSession[operation]
        }
        if (operation === 'delete') {
          return (
            interaction.current.deletingChunkId ===
              operationSession.deletingChunkId &&
            interaction.current.selectedIds === operationSession.selectedIds
          )
        }
        if (operation === 'bulkSwitch') {
          return (
            interaction.current.selectedIds === operationSession.selectedIds
          )
        }
        return true
      }
      const publishPending = () =>
        setPendingOperations({
          generation,
          operations: [...locks.current]
            .filter(([, value]) => value === generation)
            .map(([key]) => key),
        })
      publishPending()
      try {
        await work(isCurrent)
        return true
      } catch (error) {
        if (isCurrent()) {
          const forbidden =
            error instanceof APIError &&
            (error.status === 403 || error.code === '109')
          const notification = toast.error(
            t(forbidden ? 'common.errors.forbidden' : errorKey),
          )
          if (operation === 'create') creationError.current = notification
        }
        return false
      } finally {
        if (locks.current.get(operation) === generation)
          locks.current.delete(operation)
        if (scope.current?.generation === generation) publishPending()
      }
    },
    [
      generation,
      list.docId,
      list.docInfo,
      list.error,
      list.isPlaceholderData,
      list.kbId,
      list.loading,
      t,
    ],
  )

  useEffect(() => {
    clearSelection()
  }, [
    list.filterStatus,
    list.debouncedSearchKeyword,
    list.page,
    list.pageSize,
    ownerKey,
    clearSelection,
  ])

  // An edited search result may stop matching while its save still finishes.
  const saving = pending.save
  const hasLeftList =
    !!selectedChunkId &&
    !saving &&
    !list.chunks.some((chunk) => chunk.chunk_id === selectedChunkId)
  // Text that was not saved stays, whatever became of its chunk.
  const { isDirty } = editForm
  const isGone =
    useChunkGone({
      kbId: list.kbId,
      docId: list.docId,
      chunkId: selectedChunkId,
      ask: hasLeftList && isDirty,
    }) && hasLeftList
  useEffect(() => {
    if (hasLeftList && !isDirty && !isGone) resetEditForm()
  }, [hasLeftList, isDirty, isGone, resetEditForm])

  const handleSelectChunk = useCallback(
    (chunk: ChunkData) => {
      selectChunk(chunk)
      onSelectChunk?.()
    },
    [onSelectChunk, selectChunk],
  )

  /** Resolves to false when the chunk could not be read. */
  const handleStartEdit = useCallback(
    async (chunk: ChunkData) => {
      if (!list.debouncedSearchKeyword) {
        startEdit(chunk)
        onStartEdit?.()
        return true
      }
      // Search results can contain a highlighted excerpt. Never save it as
      // the source text. Read the unhighlighted row by its scoped ID first.
      return runOperation(
        'loadEdit',
        'knowledge.chunks.list.loadError',
        async (isCurrent) => {
          const result = await knowledgeAPI.document.listChunks({
            kb_id: list.kbId!,
            doc_id: list.docId!,
            id: chunk.chunk_id,
          })
          if (!isCurrent()) return
          const original = result.chunks.find(
            (row) =>
              row.chunk_id === chunk.chunk_id && row.doc_id === list.docId,
          )
          if (!original || result.doc.id !== list.docId)
            throw new Error('Chunk unavailable')
          startEdit(original)
          onStartEdit?.()
        },
      )
    },
    [
      list.debouncedSearchKeyword,
      list.docId,
      list.kbId,
      onStartEdit,
      runOperation,
      startEdit,
    ],
  )

  const handleToggleChunkStatus = useCallback(
    async (chunk: ChunkData) => {
      if (list.documentDisabled && chunk.available_int !== 1) return
      await runOperation(
        'toggle',
        'knowledge.chunks.errors.toggleStatus',
        async () => {
          await actions.toggleChunkStatus({
            chunkId: chunk.chunk_id,
            availableInt: chunk.available_int === 1 ? 0 : 1,
          })
        },
      )
    },
    [actions, list.documentDisabled, runOperation],
  )

  const handleCreateChunk = useCallback(async () => {
    if (!addForm.canSubmit) return
    await runOperation(
      'create',
      'knowledge.chunks.errors.create',
      async (isCurrent) => {
        // A fast retry can succeed while the previous failure is still on screen.
        dismissCreationError()
        const payload = await addForm.toPayloadAsync()
        if (!isCurrent()) return
        const id = await actions.createChunk(payload)
        if (isCurrent()) {
          setCreated({ id, text: payload.content })
          addForm.close()
        }
      },
    )
  }, [actions, addForm, dismissCreationError, runOperation])

  const handleEditChunk = useCallback(
    async (onSaved: () => void | Promise<void> = editForm.reset) => {
      if (!editForm.canSubmit || !list.docId) return
      await runOperation(
        'save',
        'knowledge.chunks.errors.save',
        async (isCurrent) => {
          const payload = await editForm.toPayloadAsync()
          if (!payload || !isCurrent()) return
          await actions.setChunk(payload)
          if (isCurrent()) await onSaved()
        },
      )
    },
    [actions, editForm, list.docId, runOperation],
  )

  const openDeleteSingle = useCallback((chunkId: string) => {
    setDeletingChunkId(chunkId)
    setDeleteConfirmOpen(true)
  }, [])

  const closeDeleteSingle = useCallback(() => {
    setDeleteConfirmOpen(false)
    setDeletingChunkId('')
  }, [])

  const handleDeleteChunk = useCallback(async () => {
    if (!deletingChunkId || !list.docId) return
    await runOperation(
      'delete',
      'knowledge.chunks.errors.delete',
      async (isCurrent) => {
        await actions.deleteChunks([deletingChunkId])
        if (isCurrent()) closeDeleteSingle()
      },
    )
  }, [actions, closeDeleteSingle, deletingChunkId, list.docId, runOperation])

  const openBulkDelete = useCallback(() => {
    setDeleteSelectedConfirmOpen(true)
  }, [])

  const closeBulkDelete = useCallback(() => {
    setDeleteSelectedConfirmOpen(false)
  }, [])

  const mutateSelectedChunksStatus = useCallback(
    async (availableInt: number, errorKey: 'bulkEnable' | 'bulkDisable') => {
      if (selection.selectedChunkIds.length === 0) return
      if (list.documentDisabled && availableInt === 1) return
      const errorMessageKey =
        errorKey === 'bulkEnable'
          ? 'knowledge.chunks.errors.bulkEnable'
          : 'knowledge.chunks.errors.bulkDisable'
      await runOperation('bulkSwitch', errorMessageKey, async (isCurrent) => {
        const ids = selection.selectedChunkIds
        try {
          await actions.bulkSwitchChunks({ chunkIds: ids, availableInt })
        } catch (error) {
          if (isCurrent()) {
            const rows = list.readCurrentPage()
            if (rows) {
              // Only offer to retry visible rows still in the wrong state.
              const remaining = rows.filter(
                (row) =>
                  ids.includes(row.chunk_id) &&
                  row.available_int !== availableInt,
              )
              selection.selectAll(
                true,
                remaining.map((row) => row.chunk_id),
              )
            }
          }
          throw error
        }
        if (isCurrent()) selection.clear()
      })
    },
    [actions, list, runOperation, selection],
  )

  const handleBulkEnable = useCallback(
    () => mutateSelectedChunksStatus(1, 'bulkEnable'),
    [mutateSelectedChunksStatus],
  )

  const handleBulkDisable = useCallback(
    () => mutateSelectedChunksStatus(0, 'bulkDisable'),
    [mutateSelectedChunksStatus],
  )

  const handleBulkDelete = useCallback(async () => {
    if (selection.selectedChunkIds.length === 0) return
    await runOperation(
      'delete',
      'knowledge.chunks.errors.bulkDelete',
      async (isCurrent) => {
        await actions.deleteChunks(selection.selectedChunkIds)
        if (isCurrent()) {
          selection.clear()
          closeBulkDelete()
        }
      },
    )
  }, [actions, closeBulkDelete, runOperation, selection])

  const handleStartMetaAnnotation = useCallback(() => {
    if (!list.docInfo || list.loading || list.error || list.isPlaceholderData)
      return
    metaForm.startAnnotation(list.docInfo)
  }, [list.docInfo, list.error, list.isPlaceholderData, list.loading, metaForm])

  const handleSaveMeta = useCallback(async () => {
    if (!list.docId) return
    await runOperation(
      'metadata',
      'knowledge.chunks.errors.saveMeta',
      async (isCurrent) => {
        await actions.setMeta(metaForm.toPayload())
        if (isCurrent()) metaForm.close()
      },
    )
  }, [actions, list.docId, metaForm, runOperation])

  const handleSelectAll = useCallback(
    (checked: boolean) => {
      selection.selectAll(
        checked,
        list.filteredChunks.map((chunk) => chunk.chunk_id),
      )
    },
    [list.filteredChunks, selection],
  )

  return {
    list,
    selection,
    created,
    addForm,
    editForm: {
      ...editForm,
      selectedChunk: editForm.isEditMode
        ? editForm.selectedChunk
        : (list.chunks.find((row) => row.chunk_id === selectedChunkId) ?? null),
      /** The document has no such chunk any more, so it cannot be saved. */
      isGone,
      canSubmit: editForm.canSubmit && !isGone,
    },
    metaForm,
    actions,
    pending,
    deleteState: {
      deleteConfirmOpen,
      deletingChunkId,
      deleteSelectedConfirmOpen,
      openDeleteSingle,
      closeDeleteSingle,
      openBulkDelete,
      closeBulkDelete,
    },
    previewImageId,
    setPreviewImageId,
    handleSelectChunk,
    handleStartEdit,
    handleToggleChunkStatus,
    handleCreateChunk,
    handleEditChunk,
    handleDeleteChunk,
    handleBulkEnable,
    handleBulkDisable,
    handleBulkDelete,
    handleStartMetaAnnotation,
    handleSaveMeta,
    handleSelectAll,
  }
}

export type DocumentChunksController = ReturnType<
  typeof useDocumentChunksController
>
