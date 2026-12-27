import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { agentQueryKeys } from './agent-query-keys'
import { APIError } from '@/api/client'
import {
  compilationAPI,
  type CompilationKind,
  type CompilationGroup,
} from '@/api/knowledge-compilation'
import {
  knowledgeIndexAPI,
  type DatasetStructureJob,
} from '@/api/knowledge-index'
import {
  readDocumentParser,
  updateDocumentParser,
} from '@/api/knowledge-document-parser'
import {
  parseDatasetDocuments,
  stopDatasetDocuments,
} from '@/api/knowledge-document-parsing'
import { documentKeys, TaskStatus } from '@/hooks/use-document-request'
import type { Document } from '@/types/api'

export const compilationKeys = {
  wikiPresets: () => ['compilation', 'wiki-presets'] as const,
  templates: () => ['compilation', 'builtins'] as const,
  groups: () => ['compilation', 'groups'] as const,
  dataset: (id: string) => ['compilation', 'dataset', id] as const,
  trace: (id: string, kind: CompilationKind | DatasetStructureJob) =>
    [...compilationKeys.dataset(id), 'trace', kind] as const,
  results: (id: string) => [...compilationKeys.dataset(id), 'result'] as const,
  result: (id: string, kind: string, ...parts: (string | number)[]) =>
    [...compilationKeys.results(id), kind, ...parts] as const,
}
export function useTemplateGroups(enabled = true, list = enabled) {
  const client = useQueryClient()
  const groups = useQuery({
    queryKey: compilationKeys.groups(),
    queryFn: compilationAPI.groups,
    enabled: list,
    retry: false,
  })
  const templates = useQuery({
    queryKey: compilationKeys.templates(),
    queryFn: compilationAPI.templates,
    enabled,
    retry: false,
  })
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: compilationKeys.groups() }),
      client.invalidateQueries({ queryKey: agentQueryKeys.lists() }),
    ])
  const save = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: compilationAPI.saveGroup,
    onSuccess: refresh,
  })
  const remove = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: compilationAPI.removeGroup,
    onSuccess: refresh,
  })
  return { groups, templates, save, remove }
}
export function assignedGroups(
  config?: Record<string, unknown> | null,
): string[] {
  const ext = config?.ext
  const value =
    config?.compilation_template_group_id ??
    (ext && typeof ext === 'object' && 'compilation_template_group_id' in ext
      ? ext.compilation_template_group_id
      : null)
  return Array.isArray(value)
    ? value.filter((id): id is string => typeof id === 'string' && !!id)
    : typeof value === 'string' && value
      ? [value]
      : []
}
export function toggleGroup(
  groups: CompilationGroup[],
  current: string[],
  group: CompilationGroup,
) {
  if (current.includes(group.id)) return current.filter((id) => id !== group.id)
  return [
    ...current.filter(
      (id) =>
        group.scope !== 'dataset' ||
        !groups.some((g) => g.id === id && g.scope === 'dataset'),
    ),
    group.id,
  ]
}

export function useDocumentCompilation(id: string, doc: Document) {
  const client = useQueryClient()
  const mutate = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (action: 'stop' | 'parse' | string[]) => {
      if (action === 'stop') return stopDatasetDocuments(id, [doc.id])
      if (action === 'parse') return parseDatasetDocuments(id, [doc.id])
      // Check for edits, then patch only the group IDs. Stored parser settings may be read-only.
      const current = await readDocumentParser(id, doc.id)
      if (
        current.run === TaskStatus.RUNNING ||
        JSON.stringify(assignedGroups(current.parser_config)) !==
          JSON.stringify(assignedGroups(doc.parser_config))
      )
        throw new APIError(409, 'DOCUMENT_CHANGED', 'Document changed')
      const updated = await updateDocumentParser({
        datasetId: id,
        docId: doc.id,
        patch: {
          parser_config: {
            compilation_template_group_id: action,
          },
        },
      })
      const saved = assignedGroups(updated.parser_config)
      if (
        saved.length !== action.length ||
        action.some((item) => !saved.includes(item))
      )
        throw new APIError(409, 'DOCUMENT_CHANGED', 'Document changed')
    },
    onSettled: () =>
      client.invalidateQueries({ queryKey: documentKeys.datasetLists(id) }),
  })
  return { mutate }
}

export function useCompilationTask(
  id: string,
  kind: CompilationKind | DatasetStructureJob,
) {
  const client = useQueryClient()
  const trace = useQuery({
    queryKey: compilationKeys.trace(id, kind),
    queryFn: () => knowledgeIndexAPI.trace(id, kind),
    refetchInterval: (query) => {
      const progress = query.state.data?.progress
      return typeof progress === 'number' && progress >= 0 && progress < 1
        ? 5000
        : false
    },
    retry: false,
  })
  const submit = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (action: 'run' | 'stop' | 'clear') => {
      if (action === 'run') {
        const result = await knowledgeIndexAPI.run(id, kind)
        if (!result?.task_id)
          throw new APIError(502, 'INVALID_INDEX_RESPONSE', 'Missing task ID')
        return result.task_id
      }
      if (action === 'clear' && kind === 'skill') {
        await compilationAPI.deleteSkills(id)
        return undefined
      }
      await knowledgeIndexAPI.delete(id, kind, {
        wipe: action === 'clear',
        taskId: trace.data?.id,
      })
      return undefined
    },
    onSettled: () =>
      client.invalidateQueries({ queryKey: compilationKeys.dataset(id) }),
  })
  return { trace, submit }
}
