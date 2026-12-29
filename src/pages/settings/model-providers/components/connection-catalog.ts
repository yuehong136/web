import { useState } from 'react'
import type {
  DiscoveredModel,
  TenantModel,
  InstanceModelInput,
} from '@/api/llm-provider-types'

export function useCatalogDrafts() {
  const [edits, setEdits] = useState(new Map<string, InstanceModelInput>())
  const [selected, setSelected] = useState(new Set<string>())
  function reset(names?: string[]) {
    setSelected(new Set())
    setEdits((previous) => {
      if (!names) return new Map()
      const next = new Map(previous)
      for (const name of names) next.delete(name)
      return next
    })
  }
  return {
    edits,
    selected,
    setSelected,
    reset,
    update: (model: InstanceModelInput) =>
      setEdits((previous) => new Map(previous).set(model.model_name, model)),
  }
}

export type ModelRow = {
  name: string
  candidate?: DiscoveredModel
  saved?: TenantModel
}

export function compareConnectionModels(
  items: DiscoveredModel[],
  saved: TenantModel[],
  edits?: ReadonlyMap<string, InstanceModelInput>,
) {
  const candidates = new Map(items.map((item) => [item.model_name, item]))
  const installed = new Set(saved.map((model) => model.name))
  const registered: ModelRow[] = saved.map((model) => ({
    name: model.name,
    saved: model,
    candidate: candidates.get(model.name),
  }))
  const available: ModelRow[] = items
    .filter((item) => !installed.has(item.model_name))
    .map((candidate) => ({
      name: candidate.model_name,
      candidate: { ...candidate, ...edits?.get(candidate.model_name) },
    }))
  const changed = registered.filter(
    ({ candidate, saved }) =>
      candidate &&
      saved &&
      (candidate.max_tokens !== saved.max_tokens ||
        candidate.is_tools !== saved.is_tools ||
        candidate.model_types.length !== saved.model_types.length ||
        candidate.model_types.some(
          (type) => !saved.model_types.includes(type),
        )),
  )
  return {
    available,
    registered,
    changed,
    outside: registered.filter((row) => !row.candidate),
  }
}
