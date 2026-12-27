import { useCallback, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { AgentGlobalVariable } from '@/types/agent'
import { resolveLocalizedText } from '@/lib/agent'
import { toast } from '@/lib/toast'
import { useFetchAgent } from '../hooks/use-fetch-data'
import { useSaveGraph } from '../hooks/use-save-graph'
import {
  buildGlobalVariableFromForm,
  normalizeGlobalVariables,
  type GlobalVariableFormValues,
} from './utils'

export function useGlobalVariableSheet() {
  const { t } = useTranslation()
  const { id = '' } = useParams<{ id: string }>()
  const { data: agent, refetch } = useFetchAgent()
  const { saveGraph, loading } = useSaveGraph(id, false)
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [editingKey, setEditingKey] = useState<string | null>(null)

  const variables = useMemo(
    () => normalizeGlobalVariables(agent?.dsl?.variables),
    [agent?.dsl?.variables],
  )

  const editingVariable = useMemo(
    () => (editingKey ? variables[editingKey] : null),
    [editingKey, variables],
  )

  const title = useMemo(
    () => resolveLocalizedText(agent?.title, t('agent.unnamedAsset')),
    [agent?.title, t],
  )

  const saveVariables = useCallback(
    async (
      change: (
        current: Record<string, AgentGlobalVariable>,
      ) => Record<string, AgentGlobalVariable>,
    ) => {
      const saved = await saveGraph(title, {
        globalVariables: (current) => change(normalizeGlobalVariables(current)),
      })

      if (!saved) {
        toast.error(t('agent.globalVariables.saveFailed'))
        return false
      }

      await refetch()
      return true
    },
    [refetch, saveGraph, t, title],
  )

  const showAddModal = useCallback(() => {
    setEditingKey(null)
    setAddModalOpen(true)
  }, [])

  const showEditModal = useCallback((key: string) => {
    setEditingKey(key)
    setAddModalOpen(true)
  }, [])

  const hideAddModal = useCallback(() => {
    setAddModalOpen(false)
    setEditingKey(null)
  }, [])

  const handleSubmit = useCallback(
    async (values: GlobalVariableFormValues) => {
      const variable = buildGlobalVariableFromForm(values)
      const saved = await saveVariables((current) => {
        const nextVariables = { ...current }
        if (editingKey && editingKey !== variable.name) {
          delete nextVariables[editingKey]
        }
        nextVariables[variable.name || values.name] = variable
        return nextVariables
      })
      if (saved) hideAddModal()
    },
    [editingKey, hideAddModal, saveVariables],
  )

  const handleDelete = useCallback(
    async (key: string) => {
      await saveVariables((current) => {
        const nextVariables = { ...current }
        delete nextVariables[key]
        return nextVariables
      })
    },
    [saveVariables],
  )

  return {
    variables,
    loading,
    addModalOpen,
    editingVariable,
    showAddModal,
    showEditModal,
    hideAddModal,
    handleSubmit,
    handleDelete,
  }
}
