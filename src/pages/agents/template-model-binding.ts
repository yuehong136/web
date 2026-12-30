import { modelIdSchema } from '@/api/llm-provider-types'
import type { AgentDsl } from '@/types/agent'
import type { MyLLMProvider } from '@/stores/model'

type Form = Record<string, unknown>
export type ModelKind = 'chat' | 'image2text'
export type ModelSelection = Partial<Record<ModelKind, string>>
interface Slot {
  kind: ModelKind
  tools: boolean
  forms: Form[]
  saved?: string
}

const record = (value: unknown): value is Form =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const nonEmpty = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0

/**
 * A graph node and its executable component describe one step. A nested agent
 * can also appear as a tool on its parent, without a top-level component.
 */
function modelSlots(dsl: AgentDsl) {
  const slots = new Map<string, Slot>()
  const walk = (id: string, operator: unknown, form: unknown) => {
    if (!record(form)) return
    const tools = Array.isArray(form.tools) ? form.tools : []
    const active =
      operator === 'Agent' ||
      operator === 'Categorize' ||
      (operator === 'Extractor' && nonEmpty(form.field_name))
    if (active) {
      let slot = slots.get(id)
      if (!slot) {
        slot = { kind: 'chat', tools: false, forms: [] }
        slots.set(id, slot)
      }
      if (form.llm_filter === 'image2text') slot.kind = 'image2text'
      if (tools.length > 0 || (Array.isArray(form.mcp) && form.mcp.length > 0))
        slot.tools = true
      if (nonEmpty(form.llm_id)) slot.saved = form.llm_id
      slot.forms.push(form)
    }
    tools.forEach((tool, i) => {
      if (record(tool))
        walk(
          nonEmpty(tool.id) ? tool.id : id + '/tools/' + i,
          tool.component_name,
          tool.params,
        )
    })
  }
  for (const [id, component] of Object.entries(dsl.components ?? {})) {
    walk(id, component.obj?.component_name, component.obj?.params)
  }
  for (const node of dsl.graph?.nodes ?? [])
    walk(node.id, node.data.label, node.data.form)
  return slots.values()
}

export function templateModelRequirements(dsl?: AgentDsl) {
  const groups = new Map<
    ModelKind,
    { kind: ModelKind; count: number; tools: boolean }
  >()
  if (dsl)
    for (const { kind, tools, saved } of modelSlots(dsl)) {
      if (saved) continue
      const current = groups.get(kind)
      groups.set(kind, {
        kind,
        count: (current?.count ?? 0) + 1,
        tools: tools || !!current?.tools,
      })
    }
  return [...groups.values()]
}

export function eligibleProviders(
  catalog: MyLLMProvider,
  need: { kind: ModelKind; tools: boolean },
): MyLLMProvider {
  return Object.fromEntries(
    Object.entries(catalog).map(([name, provider]) => [
      name,
      {
        ...provider,
        llm: provider.llm.filter(
          (row) =>
            modelIdSchema.safeParse(row.reference ?? row.id).success &&
            (row.model_types?.includes(need.kind) ?? row.type === need.kind) &&
            (!need.tools || row.is_tools !== false),
        ),
      },
    ]),
  )
}

export function bindTemplateModels(
  dsl: AgentDsl,
  selected: ModelSelection,
): AgentDsl {
  const copy = structuredClone(dsl)
  for (const slot of modelSlots(copy)) {
    const value = slot.saved ?? selected[slot.kind]
    if (!value || (!slot.saved && !modelIdSchema.safeParse(value).success))
      throw new Error('Missing template model')
    for (const form of slot.forms)
      if (!nonEmpty(form.llm_id)) form.llm_id = value
  }
  return copy
}
