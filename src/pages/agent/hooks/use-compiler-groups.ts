import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { compilationKeys } from '@/hooks/compilation-query-keys'
import { useSharedModelOwner } from '@/hooks/model-owner'
import {
  pipelineGroups,
  pipelineTemplate,
  type CompilerSelection,
} from '../constant/compiler'

type Entry = CompilerSelection & {
  label: string
  description?: string
  keywords?: string[]
  value: string
}
function option(
  selection: CompilerSelection,
  label: string,
  description?: string,
  keywords?: string[],
): Entry {
  return {
    ...selection,
    label,
    description,
    keywords,
    value: selection.field + ':' + selection.id,
  }
}

export function useCompilerGroups(enabled = true) {
  const { t } = useTranslation()
  const shared = useSharedModelOwner()
  const active = enabled && !shared
  const groups = useQuery({
    queryKey: compilationKeys.groups(),
    queryFn: async ({ signal }) => {
      const { compilationAPI } = await import('@/api/knowledge-compilation')
      return compilationAPI.groups({ signal })
    },
    enabled: active,
    retry: false,
  })
  const builtins = useQuery({
    queryKey: compilationKeys.templates(),
    queryFn: async () => {
      const { compilationAPI } = await import('@/api/knowledge-compilation')
      return compilationAPI.templates()
    },
    enabled: active,
    retry: false,
  })
  // A disabled observer can still see cached names from the reader's account.
  const catalogue = active && !groups.isError ? (groups.data?.groups ?? []) : []
  const options = pipelineGroups(catalogue)
  const counts = new Map<string, number>()
  for (const group of catalogue) {
    for (const item of group.templates)
      counts.set(item.id, (counts.get(item.id) ?? 0) + 1)
  }
  const saved = options.flatMap((group) =>
    group.templates
      .filter((item) => counts.get(item.id) === 1)
      .map((item) =>
        option(
          { field: 'compilation_template_id', id: item.id },
          item.name || item.display_name || item.kind,
          group.name,
          [group.name, item.kind],
        ),
      ),
  )
  const personal = options.map(({ id, name, templates }) =>
    option(
      { field: 'compilation_template_group_id', id },
      name,
      [
        t('flow.compilerCount', { total: templates.length }),
        templates.some((item) => item.kind === 'tree')
          ? t('flow.compilerTree')
          : '',
      ]
        .filter(Boolean)
        .join(' · '),
      templates.map((item) => item.name ?? item.kind),
    ),
  )
  const defaults = (active && !builtins.isError ? (builtins.data ?? []) : [])
    .filter(pipelineTemplate)
    .map((item) =>
      option(
        { field: 'builtin_compiler_id', id: item.id },
        item.display_name || item.name || item.kind,
        item.kind === 'tree' ? t('flow.compilerTree') : undefined,
        [item.kind],
      ),
    )
  const sections = [
    { label: t('flow.compilerGroups'), options: personal },
    { label: t('flow.compilerTemplates'), options: saved },
    { label: t('flow.compilerBuiltins'), options: defaults },
  ].filter((part) => part.options.length)
  const entries = sections.flatMap((part) => part.options)
  const retry = () => {
    if (groups.isError) void groups.refetch()
    if (builtins.isError) void builtins.refetch()
  }
  return {
    shared,
    sections,
    entries,
    retry,
    pending: active && (groups.isPending || builtins.isPending),
    failed: active && (groups.isError || builtins.isError),
    personalAvailable: active && groups.isSuccess && builtins.isSuccess,
  }
}
