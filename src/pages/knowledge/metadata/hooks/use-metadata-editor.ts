import { useCallback, useMemo, useState } from 'react'
import {
  InvalidMetadataNumberError,
  metadataConfigToFields,
  metadataFieldsToConfig,
} from '@/lib/metadata-config'
import type { MetadataDefinition } from '@/types/metadata'
import { useTranslation } from 'react-i18next'
import { toast } from '@/lib/toast'
import {
  useMetadataSummary,
  useBatchUpdateMetadata,
  useUpdateKBMetadataSettings,
  useUpdateDocumentMetadataSettings,
  summaryToTableData,
  tableDataToSettings,
  settingsToTableData,
} from '@/hooks/use-metadata'
import {
  MetadataManageType,
  type MetadataFieldDefinition,
  type MetadataTableData,
} from '@/types/api'
import {
  getDeleteTextConfig,
  isSettingMode as checkSettingMode,
} from '../utils'
import { buildValuePatch } from '../value-patch'
import { useDeleteConfirm } from './use-delete-confirm'
import { useFieldEditorState } from './use-field-editor-state'

const EMPTY_SETTINGS: MetadataFieldDefinition[] = []

interface UseMetadataEditorOptions {
  open: boolean
  onClose: () => void
  kbId: string
  mode: MetadataManageType
  initialSettings?: MetadataFieldDefinition[]
  initialConfig?: MetadataDefinition
  documentId?: string
  onSuccess?: (data?: MetadataDefinition) => void
}

export interface UseMetadataEditorReturn {
  tableData: MetadataTableData[]
  existingKeys: string[]
  isLoading: boolean
  isSaving: boolean
  isSettingMode: boolean
  isManageMode: boolean
  isSingleFileSettingMode: boolean
  fieldEditor: ReturnType<typeof useFieldEditorState>
  deleteConfirm: ReturnType<typeof useDeleteConfirm>
  handlers: {
    addField: () => void
    editField: (index: number) => void
    deleteField: (index: number) => void
    removeValue: (fieldIndex: number, value: string) => void
    saveField: (data: MetadataTableData) => void
    save: () => Promise<void>
  }
}

export function useMetadataEditor(
  options: UseMetadataEditorOptions,
): UseMetadataEditorReturn {
  const {
    open,
    onClose,
    kbId,
    mode,
    initialSettings = EMPTY_SETTINGS,
    initialConfig,
    documentId,
    onSuccess,
  } = options
  const { t } = useTranslation()

  const isSettingMode = checkSettingMode(mode)
  const isManageMode = mode === MetadataManageType.MANAGE
  const isUpdateSingleMode = mode === MetadataManageType.UPDATE_SINGLE
  const isValueManageMode = isManageMode || isUpdateSingleMode
  const isSingleFileSettingMode =
    mode === MetadataManageType.SINGLE_FILE_SETTING

  const [tableData, setTableData] = useState<MetadataTableData[]>([])
  const [original, setOriginal] = useState<MetadataTableData[]>([])

  const fieldEditor = useFieldEditorState(open)
  const deleteConfirm = useDeleteConfirm()

  const { data: summaryData, isLoading } = useMetadataSummary(
    kbId,
    isValueManageMode && open && (!isUpdateSingleMode || !!documentId),
    isUpdateSingleMode && documentId ? [documentId] : undefined,
  )

  const batchUpdateMutation = useBatchUpdateMetadata()
  const updateKBSettingsMutation = useUpdateKBMetadataSettings()
  const updateDocSettingsMutation = useUpdateDocumentMetadataSettings()

  const source = isValueManageMode
    ? summaryData
    : (initialConfig ?? initialSettings)
  const [previous, setPrevious] = useState<{
    open: boolean
    source: unknown
  } | null>(null)
  if (previous?.open !== open || previous.source !== source) {
    setPrevious({ open, source })
    if (
      open &&
      (previous?.open !== open ||
        (original === tableData &&
          !fieldEditor.open &&
          !deleteConfirm.state.open))
    ) {
      const rows = isValueManageMode
        ? summaryToTableData(summaryData?.summary ?? {})
        : settingsToTableData(
            initialConfig
              ? metadataConfigToFields(initialConfig)
              : initialSettings,
          )
      setOriginal(rows)
      setTableData(rows)
    }
  }
  const existingKeys = useMemo(
    () => tableData.map((item) => item.field),
    [tableData],
  )

  const deleteTextConfig = useMemo(
    () => getDeleteTextConfig(mode, t),
    [mode, t],
  )

  const addField = useCallback(() => {
    fieldEditor.openForAdd(tableData.length)
  }, [fieldEditor, tableData.length])

  const editField = useCallback(
    (index: number) => {
      const item = tableData[index]
      if (!item) return
      fieldEditor.openForEdit(index, item)
    },
    [fieldEditor, tableData],
  )

  const deleteField = useCallback(
    (index: number) => {
      const item = tableData[index]
      if (!item) return
      deleteConfirm.show(
        deleteTextConfig.fieldTitle,
        item.field,
        deleteTextConfig.fieldWarn,
        () => {
          setTableData((prev) => prev.filter((_, i) => i !== index))
        },
      )
    },
    [deleteConfirm, deleteTextConfig, tableData, setTableData],
  )

  const removeValue = useCallback(
    (fieldIndex: number, value: string) => {
      const item = tableData[fieldIndex]
      if (!item) return
      deleteConfirm.show(
        deleteTextConfig.valueTitle,
        value,
        deleteTextConfig.valueWarn,
        () => {
          setTableData((prev) =>
            prev.map((it, i) =>
              i === fieldIndex
                ? {
                    ...it,
                    originalValues: it.originalValues?.filter(
                      (_, i) => it.values[i] !== value,
                    ),
                    values: it.values.filter((v) => v !== value),
                  }
                : it,
            ),
          )
        },
      )
    },
    [deleteConfirm, deleteTextConfig, tableData, setTableData],
  )

  const saveField = useCallback(
    (data: MetadataTableData) => {
      setTableData((prev) => {
        const editingIndex = fieldEditor.editingIndex
        if (editingIndex !== null && editingIndex < prev.length) {
          return prev.map((item, i) => (i === editingIndex ? data : item))
        }
        const existingIndex = prev.findIndex(
          (item) => item.field === data.field,
        )
        if (existingIndex >= 0) {
          const existing = prev[existingIndex]
          const mergedValues = [
            ...new Set([...existing.values, ...data.values]),
          ]
          return prev.map((item, i) =>
            i === existingIndex ? { ...data, values: mergedValues } : item,
          )
        }
        return [...prev, data]
      })
      fieldEditor.close()
    },
    [fieldEditor, setTableData],
  )

  const save = useCallback(async () => {
    try {
      if (isValueManageMode) {
        if (!summaryData || (isUpdateSingleMode && !documentId)) {
          toast.error(t('knowledge.metadata.editor.unavailable'))
          return
        }
        const { updates, deletes } = buildValuePatch(original, tableData)
        if (updates.length || deletes.length) {
          await batchUpdateMutation.mutateAsync({
            dataset_id: kbId,
            selector: {
              document_ids:
                isUpdateSingleMode && documentId ? [documentId] : undefined,
            },
            deletes,
            updates,
          })
        }
        onSuccess?.()
        onClose()
      } else if (isSingleFileSettingMode && documentId) {
        const settings = metadataFieldsToConfig(
          tableDataToSettings(tableData),
          initialConfig,
        )
        await updateDocSettingsMutation.mutateAsync({
          kb_id: kbId,
          doc_id: documentId,
          metadata: settings,
        })
        onSuccess?.(settings)
        onClose()
      } else if (isSettingMode) {
        const settings = metadataFieldsToConfig(
          tableDataToSettings(tableData),
          initialConfig,
        )
        await updateKBSettingsMutation.mutateAsync({
          kb_id: kbId,
          metadata: settings,
        })
        onSuccess?.(settings)
        onClose()
      }
    } catch (error) {
      if (error instanceof InvalidMetadataNumberError)
        toast.error(t('knowledge.metadata.editor.invalidNumber'))
      // Mutation failures already surface feedback; keep the draft open.
    }
  }, [
    batchUpdateMutation,
    documentId,
    initialConfig,
    isSettingMode,
    isSingleFileSettingMode,
    isUpdateSingleMode,
    isValueManageMode,
    kbId,
    onClose,
    onSuccess,
    original,
    summaryData,
    tableData,
    t,
    updateDocSettingsMutation,
    updateKBSettingsMutation,
  ])

  const isSaving =
    updateKBSettingsMutation.isPending ||
    updateDocSettingsMutation.isPending ||
    batchUpdateMutation.isPending

  return {
    tableData,
    existingKeys,
    isLoading,
    isSaving,
    isSettingMode,
    isManageMode,
    isSingleFileSettingMode,
    fieldEditor,
    deleteConfirm,
    handlers: {
      addField,
      editField,
      deleteField,
      removeValue,
      saveField,
      save,
    },
  }
}
