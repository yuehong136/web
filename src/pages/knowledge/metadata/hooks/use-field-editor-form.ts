import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { metadataNumbers, metadataNumericType } from '@/lib/metadata-config'
import type { MetadataTableData, MetadataValueType } from '@/types/api'

interface UseFieldEditorFormOptions {
  open: boolean
  initialData?: Omit<MetadataTableData, 'description'> & {
    description?: string
  }
  existingKeys: string[]
  onSave: (data: MetadataTableData) => void
  onClose: () => void
}

interface FieldEditorErrors {
  field?: string
  values?: string
}

export interface UseFieldEditorFormReturn {
  formData: MetadataTableData
  tempValues: string[]
  errors: FieldEditorErrors
  hasErrors: boolean
  handlers: {
    fieldChange: (value: string) => void
    typeChange: (value: MetadataValueType) => void
    descriptionChange: (value: string) => void
    restrictChange: (checked: boolean) => void
    valueChange: (index: number, value: string) => void
    addValue: () => void
    deleteValue: (index: number) => void
    save: () => void
    close: () => void
  }
}

const EMPTY_FORM: MetadataTableData = {
  field: '',
  valueType: 'string',
  description: '',
  values: [],
  restrictDefinedValues: false,
}

const FIELD_NAME_REGEX = /^[a-zA-Z_]*$/

export function useFieldEditorForm(
  options: UseFieldEditorFormOptions,
): UseFieldEditorFormReturn {
  const { open, initialData, existingKeys, onSave, onClose } = options
  const { t } = useTranslation()

  const [formData, setFormData] = useState<MetadataTableData>(EMPTY_FORM)
  const [rows, setRows] = useState<
    Array<{ value: string; original: string | null }>
  >([])
  const tempValues = rows.map((row) => row.value)
  const [errors, setErrors] = useState<FieldEditorErrors>({})

  const resetInputs = [open, initialData]
  const [previousInputs, setPreviousInputs] = useState<unknown[] | null>(null)
  if (
    previousInputs === null ||
    resetInputs.some((value, index) => !Object.is(value, previousInputs[index]))
  ) {
    setPreviousInputs(resetInputs)

    if (open) {
      if (initialData) {
        setFormData({
          ...initialData,
          valueType: initialData.valueType ?? 'string',
          field: initialData.field,
          description: initialData.description || '',
          values: initialData.values,
          restrictDefinedValues: initialData.restrictDefinedValues || false,
        })
        setRows(
          initialData.values.map((value, i) => ({
            value,
            original: initialData.originalValues
              ? (initialData.originalValues[i] ?? null)
              : value,
          })),
        )
      } else {
        setFormData(EMPTY_FORM)
        setRows([])
      }
      setErrors({})
    }
  }

  const fieldChange = (value: string) => {
    if (!FIELD_NAME_REGEX.test(value)) return
    setFormData((prev) => ({ ...prev, field: value }))
    if (existingKeys.includes(value)) {
      setErrors((prev) => ({
        ...prev,
        field: t('knowledge.metadata.editor.duplicateField'),
      }))
    } else {
      setErrors((prev) => ({ ...prev, field: undefined }))
    }
  }

  const typeChange = (value: MetadataValueType) => {
    setFormData((prev) => ({ ...prev, valueType: value }))
    setErrors((prev) => ({ ...prev, values: undefined }))
  }

  const descriptionChange = (value: string) => {
    setFormData((prev) => ({ ...prev, description: value }))
  }

  const restrictChange = (checked: boolean) => {
    setFormData((prev) => ({ ...prev, restrictDefinedValues: checked }))
  }

  const duplicateValue = tempValues.some(
    (value, index) => value.trim() && tempValues.indexOf(value) !== index,
  )
  const valueError = duplicateValue
    ? t('knowledge.metadata.editor.duplicateValue')
    : errors.values
  const valueChange = (index: number, value: string) => {
    setErrors((prev) => ({ ...prev, values: undefined }))
    setRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, value } : row)),
    )
  }

  const addValue = () =>
    setRows((prev) => [...prev, { value: '', original: null }])
  const deleteValue = (index: number) => {
    setRows((prev) => prev.filter((_, i) => i !== index))
    setErrors((prev) => ({ ...prev, values: undefined }))
  }

  const save = () => {
    if (!formData.field.trim()) {
      setErrors((prev) => ({
        ...prev,
        field: t('knowledge.metadata.editor.requiredField'),
      }))
      return
    }
    if (errors.field || valueError) return
    // An empty match means "all values" in the batch API.
    if (
      initialData?.originalValues &&
      rows.some((row) => row.original === '' && row.value.trim())
    ) {
      setErrors((prev) => ({
        ...prev,
        values: t('knowledge.metadata.editor.emptyMatch'),
      }))
      return
    }

    const numericType = metadataNumericType(
      formData.valueType,
      formData.definition,
    )
    try {
      if (numericType) metadataNumbers(tempValues, numericType === 'integer')
    } catch {
      setErrors((prev) => ({
        ...prev,
        values: t('knowledge.metadata.editor.invalidNumber'),
      }))
      return
    }
    const filled = rows.filter(
      (row) => row.value.trim() || (row.original === '' && row.value === ''),
    )
    onSave({
      ...formData,
      values: filled.map((row) => row.value),
      originalValues: filled.map((row) => row.original),
    })
  }

  const close = () => {
    setFormData(EMPTY_FORM)
    setRows([])
    setErrors({})
    onClose()
  }

  return {
    formData,
    tempValues,
    errors: { ...errors, values: valueError },
    hasErrors: Boolean(errors.field || valueError),
    handlers: {
      fieldChange,
      typeChange,
      descriptionChange,
      restrictChange,
      valueChange,
      addValue,
      deleteValue,
      save,
      close,
    },
  }
}
