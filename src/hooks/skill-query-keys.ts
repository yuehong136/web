import type { SkillListParams, SkillSearchMode } from '@/api/skill-types'

// Model changes invalidate both inventories. Keeping the keys separate lets
// the main composer read defaults without loading the skill administration APIs.
export const skillKeys = {
  all: ['skill-assets'] as const,
  capabilities: () => [...skillKeys.all, 'capabilities'] as const,
  models: () => [...skillKeys.all, 'models'] as const,
  spaces: (params: SkillListParams) =>
    [...skillKeys.all, 'spaces', params] as const,
  space: (id: string) => [...skillKeys.all, 'space', id] as const,
  skills: (space: string, params: SkillListParams) =>
    [...skillKeys.space(space), 'skills', params] as const,
  skill: (space: string, skill: string) =>
    [...skillKeys.space(space), 'skill', skill] as const,
  files: (space: string, version: string) =>
    [...skillKeys.space(space), 'files', version] as const,
  file: (space: string, version: string, path: string) =>
    [...skillKeys.files(space, version), path] as const,
  config: (space: string) => [...skillKeys.space(space), 'config'] as const,
  search: (space: string, query: string, mode: SkillSearchMode, page: number) =>
    [...skillKeys.space(space), 'search', query, mode, page] as const,
  operations: () => ['skill-operation'] as const,
  operation: (id: string) => [...skillKeys.operations(), id] as const,
}

export const skillCoreKeys = {
  all: ['skill-core'] as const,
  spaces: () => [...skillCoreKeys.all, 'spaces'] as const,
  models: () => [...skillCoreKeys.all, 'models'] as const,
  protocols: () => [...skillCoreKeys.all, 'protocols'] as const,
  space: (id: string) => [...skillCoreKeys.all, 'space', id] as const,
  search: (space: string, query: string, page: number) =>
    [...skillCoreKeys.all, 'search', space, query, page] as const,
  children: (folder: string) =>
    [...skillCoreKeys.all, 'children', folder] as const,
  tree: (folder: string) => [...skillCoreKeys.all, 'tree', folder] as const,
  file: (id: string) => [...skillCoreKeys.all, 'file', id] as const,
  config: (space: string) => [...skillCoreKeys.all, 'config', space] as const,
}
