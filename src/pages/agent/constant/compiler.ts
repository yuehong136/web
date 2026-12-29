import type { AgentDsl } from '@/types/agent'
import type {
  CompilationGroup,
  CompilationTemplate,
} from '@/api/knowledge-compilation'

export const initialCompilerValues = {
  llm_id: '',
  outputs: { chunks: { type: 'Array<Object>', value: [] } },
}

export const compilerFields = [
  'compilation_template_group_id',
  'compilation_template_id',
  'builtin_compiler_id',
] as const
const retired = [
  'compilation_template_group_ids',
  'group_ids',
  'template_group_ids',
  'compilation_template_ids',
  'template_ids',
  'variant',
]
export type CompilerSelection = {
  field: (typeof compilerFields)[number]
  id: string
}
export type CompilerFormValues = typeof initialCompilerValues &
  Record<string, unknown>

export function compilerSelection(
  value: unknown,
): CompilerSelection | 'invalid' | undefined {
  if (!value || typeof value !== 'object') return undefined
  if (retired.some((key) => key in value)) return 'invalid'
  const fields = compilerFields.filter((key) => key in value)
  if (!fields.length) return undefined
  const field = fields[0]!
  const id = (value as Record<string, unknown>)[field]
  if (fields.length !== 1 || typeof id !== 'string' || !id.trim())
    return 'invalid'
  return { field, id: id.trim() }
}

// A complete draft replaces the previous source even when clearing it.
// Other node updates are partial patches and retain unrelated fields.
export function isCompilerDraft(value: unknown): value is CompilerFormValues {
  return (
    !!value &&
    typeof value === 'object' &&
    'outputs' in value &&
    'llm_id' in value
  )
}

export function selectCompiler(
  form: CompilerFormValues,
  choice?: CompilerSelection,
) {
  const next = { ...form }
  for (const key of [...compilerFields, ...retired]) delete next[key]
  if (choice) next[choice.field] = choice.id
  return next
}

export function compilerConfigured(form: unknown) {
  if (
    !form ||
    typeof form !== 'object' ||
    ('llm_id' in form &&
      (typeof form.llm_id !== 'string' ||
        (form.llm_id !== '' && !form.llm_id.trim())))
  )
    return false
  const selection = compilerSelection(form)
  return !!selection && selection !== 'invalid'
}

export function compilerCanSave(dsl: AgentDsl, release = false) {
  return Object.values(dsl.components).every(({ obj }) => {
    if (obj.component_name !== 'Compiler') return true
    return release
      ? compilerConfigured(obj.params)
      : compilerSelection(obj.params) !== 'invalid'
  })
}

export function pipelineTemplate(template: CompilationTemplate) {
  return (
    !!template.kind &&
    !!template.id?.trim() &&
    template.kind !== 'wiki' &&
    template.kind !== 'empty'
  )
}

export function pipelineGroups(groups: CompilationGroup[]) {
  return groups.filter(
    (group) =>
      group.scope === 'file' &&
      group.templates.length > 0 &&
      group.templates.every(pipelineTemplate),
  )
}
