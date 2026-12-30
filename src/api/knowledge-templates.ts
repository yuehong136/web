import { APIError } from './client'
import { optionalTreeSettings } from '../lib/knowledge/raptor-config'

export interface WikiPreset {
  id: string
  topic: string
  instruction: string
  example: string
}
export interface CompilationTemplate {
  id: string
  name?: string
  kind: string
  config: Record<string, unknown>
  description?: string
  display_name?: string
}
export interface CompilationGroup {
  id: string
  name: string
  description?: string
  scope: 'file' | 'dataset'
  templates: CompilationTemplate[]
}
export interface GroupDraft {
  id?: string
  name: string
  templates: Array<Omit<CompilationTemplate, 'id'> & { id?: string }>
  description?: string
}

export function supportsSemanticRechunk(kind: string) {
  return [
    'knowledge_graph',
    'mind_map',
    'page_index',
    'timeline',
    'hypergraph',
    'list',
    'set',
  ].includes(kind)
}

// Missing and blank modes are the documented entity default. Reject malformed
// modes before a save could change the organization of an existing wiki.
export function wikiMode(config: Record<string, unknown>) {
  if ('plan' in config) return undefined
  const value = config.mode
  if (value == null) return 'entity'
  if (typeof value !== 'string') return undefined
  const mode = value.trim().toLowerCase()
  if (!mode || mode === 'entity') return 'entity'
  return mode === 'topic' ? 'topic' : undefined
}

export function validTemplateConfigs(templates: GroupDraft['templates']) {
  return (
    Array.isArray(templates) &&
    templates.every((template) => {
      const config = template?.config
      return (
        config &&
        typeof config === 'object' &&
        !Array.isArray(config) &&
        (template.kind !== 'tree' ||
          optionalTreeSettings.safeParse(config.raptor).success) &&
        (template.kind !== 'wiki' || !!wikiMode(config)) &&
        (config.rechunk === undefined || typeof config.rechunk === 'boolean') &&
        (config.rechunk_rules === undefined ||
          typeof config.rechunk_rules === 'string') &&
        (!config.rechunk || supportsSemanticRechunk(template.kind))
      )
    })
  )
}

export function verifyGroup(group: CompilationGroup, id?: string) {
  if (
    !group?.id ||
    (id && group.id !== id) ||
    !validTemplateConfigs(group.templates)
  )
    throw new APIError(502, 'INVALID_GROUP', 'Invalid compilation group')
  return group
}

export function groupPayload(group: GroupDraft) {
  return {
    name: group.name.trim(),
    description: group.description ?? '',
    templates: group.templates.map(
      ({ id, name, display_name, kind, config, description }) => ({
        ...(group.id && id ? { id } : {}),
        name: display_name || name,
        kind,
        config:
          kind === 'wiki' ? { ...config, mode: wikiMode(config) } : config,
        description: description ?? '',
      }),
    ),
  }
}
