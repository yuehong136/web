import { useLayoutEffect, useRef, useState } from 'react'
import { APIError, apiClient } from '@/api/client'
import { modelProvidersAPI } from '@/api/llm-providers'
import type { InstanceUpdate, ModelInstance } from '@/api/llm-provider-types'
import { useModelProviderMutation } from '@/hooks/use-model-provider-mutation'
import {
  planConnections,
  renamePending,
  submitConnections,
  type BatchError,
  type NewConnection,
  type PendingConnection,
} from './connection-batch'

export function useConnectionBatch(onSaved: (instance: ModelInstance) => void) {
  const [provider, setProvider] = useState('')
  const [entries, setEntries] = useState<PendingConnection[]>([])
  const [failure, setFailure] = useState<BatchError>()
  const counter = useRef(0)
  const operation = useRef<AbortController | null>(null)
  const mutation = useModelProviderMutation<ModelInstance | undefined>()
  const saving = mutation.isPending
  useLayoutEffect(
    () => () => {
      operation.current?.abort()
    },
    [],
  )

  const change = (name: string, entry: PendingConnection) => {
    if (operation.current || (entries.length && provider !== name)) return
    setFailure(undefined)
    setProvider(name)
    setEntries((old) =>
      old.some((x) => x.id === entry.id)
        ? old.map((x) => (x.id === entry.id ? entry : x))
        : [...old, entry],
    )
  }
  const remove = (id?: string) => {
    if (operation.current) return
    setFailure(undefined)
    setEntries((old) => (id ? old.filter((x) => x.id !== id) : []))
  }
  const stageNew = (
    name: string,
    draft: Omit<NewConnection, 'kind' | 'id'>,
    id?: string,
  ) => {
    change(name, {
      kind: 'create',
      id: id ?? 'draft-' + ++counter.current,
      ...draft,
    })
  }
  const stageEdit = (original: ModelInstance, changes: InstanceUpdate) => {
    if (!Object.keys(changes).length) remove(original.id)
    else
      change(original.provider_name, {
        kind: 'update',
        id: original.id,
        original,
        changes,
      })
  }
  const save = async (inventory: ModelInstance[]) => {
    if (operation.current) return
    const plan = planConnections(entries, inventory)
    if ('error' in plan) {
      setFailure(plan.error)
      return
    }
    if (!plan.steps.length) {
      remove()
      return
    }
    setFailure(undefined)
    const request = new AbortController()
    operation.current = request
    // Drop unchanged edits now. For real writes only consume an acknowledged item.
    const sameOwner = apiClient.captureOwner()
    setEntries([...plan.steps])
    let completed = 0
    try {
      const created = await mutation.mutateAsync((current) =>
        submitConnections(
          modelProvidersAPI,
          provider,
          plan.steps,
          () => sameOwner() && current(),
          (id) => {
            completed++
            setEntries((old) => old.filter((x) => x.id !== id))
          },
          request.signal,
        ),
      )
      if (created && !request.signal.aborted) onSaved(created)
    } catch (error) {
      const step = plan.steps[completed]
      if (sameOwner() && !request.signal.aborted && step)
        setFailure({
          id: step.id,
          reason:
            error instanceof APIError && error.status === 409
              ? 'nameTaken'
              : 'failed',
        })
    } finally {
      // The mutation cache retains the callback until its GC window elapses.
      plan.steps = []
      operation.current = null
      mutation.reset()
    }
  }
  return {
    entries,
    provider,
    active: entries.length > 0,
    saving,
    failure,
    stageNew,
    stageEdit,
    remove,
    save,
    rename: (entry: PendingConnection, name: string) =>
      change(provider, renamePending(entry, name)),
  }
}

export type ConnectionBatch = ReturnType<typeof useConnectionBatch>
