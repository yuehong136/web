import type { CompilationKind } from '@/api/knowledge-compilation'
import type { DatasetStructureJob } from '@/api/knowledge-index'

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
