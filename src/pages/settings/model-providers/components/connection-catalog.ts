import type { DiscoveredModel, TenantModel } from '@/api/llm-provider-types'

export type ModelRow = {
  name: string
  candidate?: DiscoveredModel
  saved?: TenantModel
}

export function compareConnectionModels(
  items: DiscoveredModel[],
  saved: TenantModel[],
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
    .map((candidate) => ({ name: candidate.model_name, candidate }))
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
