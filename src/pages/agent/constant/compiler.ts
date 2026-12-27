import type { CompilationGroup } from '@/api/knowledge-compilation'

export const initialCompilerValues = {
  llm_id: '',
  compilation_template_group_ids: [] as string[],
  outputs: { chunks: { type: 'Array<Object>', value: [] } },
}

export function pipelineGroups(groups: CompilationGroup[]) {
  return groups.filter(
    (group) =>
      group.scope === 'file' &&
      group.templates.some(
        ({ kind }) => kind && kind !== 'artifacts' && kind !== 'empty',
      ),
  )
}

export function compilerConfigured(form: unknown) {
  if (
    !form ||
    typeof form !== 'object' ||
    ('llm_id' in form &&
      (typeof form.llm_id !== 'string' ||
        (form.llm_id !== '' && !form.llm_id.trim()))) ||
    !('compilation_template_group_ids' in form)
  )
    return false
  const ids = form.compilation_template_group_ids
  return (
    Array.isArray(ids) &&
    ids.length > 0 &&
    ids.every((id: unknown) => typeof id === 'string' && id.trim().length > 0)
  )
}
