import { APIError, apiClient } from './client'
import { readNavigation } from './knowledge-navigation'
import { collectListWindow } from './list-pagination'
import { knowledgeRestConfig } from './knowledge-config'

export type SourceKind = 'wiki' | 'graph' | 'mindmap' | 'timeline' | 'tree'

export interface SourceChanges {
  newly_uploaded: number
  removed: number
  newly_uploaded_doc_ids: string[]
  removed_doc_ids: string[]
  involved_doc_ids: string[]
  eligible_doc_ids: string[]
}

function sourceIds(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every((id) => typeof id === 'string' && id.trim()) &&
    new Set(value).size === value.length
  )
}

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

function validTemplateConfigs(templates: GroupDraft['templates']) {
  return (
    Array.isArray(templates) &&
    templates.every((template) => {
      const config = template?.config
      return (
        config &&
        typeof config === 'object' &&
        !Array.isArray(config) &&
        (config.rechunk === undefined || typeof config.rechunk === 'boolean') &&
        (config.rechunk_rules === undefined ||
          typeof config.rechunk_rules === 'string') &&
        (!config.rechunk || supportsSemanticRechunk(template.kind))
      )
    })
  )
}

function verifyGroup(group: CompilationGroup, id?: string) {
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
        config,
        description: description ?? '',
      }),
    ),
  }
}

export interface CompilationGraph {
  entities: {
    id?: string
    slug?: string
    aliases?: string[]
    name: string
    description?: string
    mention_count?: number
    type?: string
    weight?: number
    source_chunk_ids?: string[]
    sources?: {
      document_id: string
      document_name?: string
      chunk_ids: string[]
    }[]
  }[]
  relations: {
    from: string
    to: string
    from_type?: string
    to_type?: string
    type?: string
    description?: string
  }[]
}
export type DatasetStructureKind =
  'graph' | 'mindmap' | 'timeline' | 'session_graph' | 'session_essence'
export interface StructureGraph extends CompilationGraph {
  kind?: string
  template_id: string
  template_name: string
  document_preview?: boolean
}
export interface ArtifactTopic {
  page_count: number
  topic: string
  title: string
  slug: string
}
export interface ArtifactItem {
  topic?: string
  page_type: string
  slug: string
  title: string
  summary?: string
}
export interface Article extends ArtifactItem {
  can_edit?: boolean
  id?: string
  content_md_rendered: string
  source_doc_ids?: string[]
  source_chunk_ids?: string[]
}
export interface Revision {
  id: string
  kb_id: string
  file_id: string
  slug: string
  title: string
  comments?: string
  create_time: number
}
export interface CompilationHit {
  id: string
  compile_kwd: string
  title: string
  content: string
  score: number
  doc_id: string
  source_chunk_ids: string[]
  slug_kwd: string
  page_type_kwd: string
}
export interface SkillNode {
  kwd: string
  title: string
  page_type: string
  children: SkillNode[]
  outlinks: number
  inlinks: number
}
interface SkillTree {
  kb_id: string
  can_delete?: boolean
  total: number
  tree: SkillNode[]
}
interface SkillPage {
  id: string
  kb_id: string
  kwd: string
  title: string
  content_md: string
  inlinks: string[]
  outlinks: string[]
  source_doc_ids: string[]
}
export type CompilationKind = 'wiki' | 'skill'

const config = { ...knowledgeRestConfig, responseContract: 'rest200' } as const
const groupsPath = '/v1/compilation-template-groups'
const datasetPath = (id: string) => '/v1/datasets/' + encodeURIComponent(id)
function segment(value: string) {
  if (!value || value === '.' || value === '..' || /[\\/]/.test(value))
    throw new APIError(400, 'INVALID_PATH', 'Invalid path')
  return encodeURIComponent(value)
}
function skillPath(id: string, key?: string) {
  const path = '/v1/datasets/' + segment(id) + '/skills'
  return key === undefined
    ? path
    : path + '/' + key.split('/').map(segment).join('/')
}

function validSkills(tree: SkillTree, id: string): boolean {
  if (
    !tree ||
    tree.kb_id !== id ||
    !Array.isArray(tree.tree) ||
    !Number.isSafeInteger(tree.total) ||
    tree.total < 0
  )
    return false
  const seen = new Set<string>()
  const nodes = [...tree.tree]
  for (const node of nodes) {
    if (
      typeof node?.kwd !== 'string' ||
      seen.has(node.kwd) ||
      typeof node.title !== 'string' ||
      typeof node.page_type !== 'string' ||
      !Array.isArray(node.children) ||
      !Number.isSafeInteger(node.outlinks) ||
      node.outlinks < 0 ||
      !Number.isSafeInteger(node.inlinks) ||
      node.inlinks < 0
    )
      return false
    if (
      node.kwd
        .split('/')
        .some(
          (part) =>
            !part.trim() || ['.', '..'].includes(part) || part.includes('\\'),
        )
    )
      return false
    seen.add(node.kwd)
    nodes.push(...node.children)
  }
  return nodes.length === tree.total
}

function pagePath(id: string, page: ArtifactItem) {
  return (
    datasetPath(id) +
    '/artifacts/' +
    segment(page.page_type) +
    '/' +
    page.slug.split('/').map(segment).join('/')
  )
}
function checkedArticle(page: ArtifactItem, result: Article | null) {
  if (result === null) return null
  if (
    result?.slug !== page.slug ||
    result.page_type !== page.page_type ||
    typeof result.content_md_rendered !== 'string' ||
    (result.can_edit !== undefined && typeof result.can_edit !== 'boolean')
  )
    throw new APIError(502, 'INVALID_ARTICLE', 'Unexpected Wiki page')
  return result
}

export const RAPTOR_DATASET_DOC = 'graph_raptor_x'
const graphPath = (id: string, doc: string) =>
  datasetPath(id) + '/documents/' + segment(doc) + '/structure/graph'
export const compilationAPI = {
  navigation: (id: string, keywords = '', signal?: AbortSignal) =>
    readNavigation(id, keywords, undefined, signal),
  navigationChildren: (
    id: string,
    name: string,
    keywords = '',
    signal?: AbortSignal,
  ) => readNavigation(id, keywords, name, signal),
  deleteNavigation: (
    id: string,
    revision: string,
    target: { node: string } | { all: true },
  ) => {
    if (!/^[0-9a-f]{64}$/.test(revision))
      throw new APIError(400, 'INVALID_REVISION', 'Missing navigation revision')
    const base = '/v1/datasets/' + segment(id) + '/navigation'
    const path =
      'all' in target && target.all === true
        ? base
        : base + '/' + segment('node' in target ? target.node : '')
    return apiClient
      .delete<{ deleted: number }>(path, { ...config, params: { revision } })
      .then((result) => {
        if (!Number.isSafeInteger(result?.deleted) || result.deleted < 0)
          throw new APIError(
            502,
            'INVALID_NAVIGATION_DELETION',
            'Unconfirmed navigation deletion',
          )
        return result
      })
  },
  search: (id: string, q: string, limit = 10, signal?: AbortSignal) =>
    apiClient.get<{ items: CompilationHit[] }>(
      datasetPath(id) + '/compilation/search',
      { ...config, params: { q, limit }, signal },
    ),
  wikiPresets: ({ signal }: { signal?: AbortSignal } = {}) =>
    apiClient
      .get<WikiPreset[]>('/v1/compilation-templates/wiki-presets', {
        ...config,
        signal,
      })
      .then((items) => {
        if (
          !Array.isArray(items) ||
          !sourceIds(items.map((item) => item?.id)) ||
          items.some(
            (item) =>
              typeof item.topic !== 'string' ||
              typeof item.instruction !== 'string' ||
              typeof item.example !== 'string',
          )
        ) {
          throw new APIError(502, 'INVALID_WIKI_PRESET', 'Invalid Wiki layout')
        }
        return items
      }),
  templates: () =>
    apiClient
      .get<CompilationTemplate[]>('/v1/compilation-templates/builtins', config)
      .then((templates) => {
        if (!validTemplateConfigs(templates))
          throw new APIError(
            502,
            'INVALID_TEMPLATES',
            'Invalid compilation templates',
          )
        return templates
      }),
  groups: ({ signal }: { signal?: AbortSignal } = {}) =>
    collectListWindow<{ groups: CompilationGroup[]; total: number }, 'groups'>(
      null,
      (params) =>
        apiClient.get<{ groups: CompilationGroup[]; total: number }>(
          groupsPath,
          { ...config, params, signal },
        ),
      'groups',
      signal,
    ).then((result) => {
      for (const group of result.groups) verifyGroup(group)
      return result
    }),
  group: async (id: string, signal?: AbortSignal) => {
    const group = await apiClient.get<CompilationGroup>(
      groupsPath + '/' + segment(id),
      { ...config, signal },
    )
    return verifyGroup(group, id)
  },
  saveGroup: async (group: GroupDraft) => {
    if (!validTemplateConfigs(group.templates))
      throw new APIError(
        400,
        'INVALID_TEMPLATES',
        'Invalid compilation templates',
      )
    const payload = groupPayload(group)
    const response = group.id
      ? await apiClient.put<CompilationGroup>(
          groupsPath + '/' + segment(group.id),
          payload,
          config,
        )
      : await apiClient.post<CompilationGroup>(groupsPath, payload, config)
    return verifyGroup(response, group.id)
  },
  removeGroup: (group: string) =>
    apiClient.delete(groupsPath + '/' + segment(group), config),
  datasetStructure: (
    id: string,
    kind: DatasetStructureKind,
    signal?: AbortSignal,
    keywords = '',
  ) =>
    apiClient.get<{
      templates: StructureGraph[]
      kind: string
      can_write: boolean
      stale: boolean
    }>(datasetPath(id) + '/artifacts/structure', {
      params: keywords ? { kind, keywords } : { kind },
      ...config,
      signal,
    }),
  structure: (id: string, doc: string, keywords = '', signal?: AbortSignal) =>
    apiClient.get<{ templates: StructureGraph[] }>(graphPath(id, doc), {
      ...config,
      signal,
      params: keywords ? { keywords } : undefined,
    }),
  deleteRaptorTree: async (id: string, doc: string) => {
    const result = await apiClient.delete<{ deleted: number }>(
      graphPath(id, doc),
      { ...config, params: { template_id: 'raptor' } },
    )
    if (result?.deleted !== 1)
      throw new APIError(502, 'INVALID_DELETE', 'RAPTOR deletion unconfirmed')
  },
  async sourceChanges(
    id: string,
    kind: SourceKind = 'wiki',
    signal?: AbortSignal,
  ) {
    const data = await apiClient.get<SourceChanges>(
      datasetPath(id) + '/artifacts/alteration',
      { ...config, params: { kind }, signal },
    )
    if (
      !sourceIds(data?.newly_uploaded_doc_ids) ||
      !sourceIds(data?.removed_doc_ids) ||
      !sourceIds(data?.eligible_doc_ids) ||
      !sourceIds(data?.involved_doc_ids) ||
      data.newly_uploaded !== data.newly_uploaded_doc_ids.length ||
      data.removed !== data.removed_doc_ids.length
    )
      throw new APIError(
        502,
        'INVALID_COMPILATION_SOURCES',
        'Incomplete source comparison',
      )
    return data
  },
  artifactTopics: (
    id: string,
    params: { page: number; page_size: number },
    signal?: AbortSignal,
  ) =>
    apiClient.get<{ total: number; items: ArtifactTopic[] }>(
      datasetPath(id) + '/artifacts/topics',
      { ...config, params, signal },
    ),
  articles: (
    id: string,
    page: number,
    topic?: string,
    signal?: AbortSignal,
    pageSize = 20,
  ) =>
    apiClient.get<{ total: number; items: ArtifactItem[] }>(
      datasetPath(id) + '/artifacts',
      {
        ...config,
        params: { page, page_size: pageSize, ...(topic ? { topic } : {}) },
        signal,
      },
    ),
  /** The whole table of contents, which reading moves through in order. */
  allArticles: async (id: string, signal?: AbortSignal) => {
    const directory = await collectListWindow<
      { total: number; items: { id: string; item: ArtifactItem }[] },
      'items'
    >(
      null,
      async ({ page, page_size }) => {
        const result = await compilationAPI.articles(
          id,
          page,
          undefined,
          signal,
          page_size,
        )
        if (!Array.isArray(result?.items))
          throw new APIError(502, 'INVALID_ARTICLES', 'Invalid Wiki directory')
        return {
          total: result.total,
          items: result.items.map((item) => {
            if (
              !item ||
              typeof item.page_type !== 'string' ||
              !item.page_type.trim() ||
              typeof item.slug !== 'string' ||
              !item.slug.trim() ||
              typeof item.title !== 'string'
            )
              throw new APIError(
                502,
                'INVALID_ARTICLE',
                'Invalid Wiki directory entry',
              )
            return { id: pagePath(id, item), item }
          }),
        }
      },
      'items',
      signal,
    )
    return directory.items.map(({ item }) => item)
  },
  article: (id: string, page: ArtifactItem) =>
    apiClient
      .get<Article | null>(pagePath(id, page), config)
      .then((result) => checkedArticle(page, result)),
  update: (
    id: string,
    page: ArtifactItem,
    content: string,
    comments?: string,
  ) =>
    apiClient
      .put<Article | null>(
        pagePath(id, page),
        { content_md: content, comments },
        config,
      )
      .then((result) => checkedArticle(page, result)),
  graph: (
    id: string,
    params?: { keywords?: string; node?: string; top_n?: number },
    signal?: AbortSignal,
  ) =>
    apiClient.get<CompilationGraph>(datasetPath(id) + '/artifacts/graph', {
      ...config,
      params,
      signal,
    }),
  revisions: async (
    id: string,
    slug: string,
    page: number,
    signal?: AbortSignal,
  ) => {
    const data = await apiClient.get<{ commits: Revision[]; total: number }>(
      datasetPath(id) + '/commits',
      { ...config, params: { slug, page, page_size: 20 }, signal },
    )
    if (
      !slug ||
      !data.commits.every((item) => item.kb_id === id && item.slug === slug)
    )
      throw new APIError(502, 'INVALID_HISTORY', 'Unexpected article history')
    return data
  },
  revision: async (
    id: string,
    slug: string,
    commit: string,
    signal?: AbortSignal,
  ) => {
    const result = await apiClient.get<
      Revision & { diff: string; content_after: string }
    >(datasetPath(id) + '/commits/' + segment(commit), { ...config, signal })
    if (
      result.id !== commit ||
      result.kb_id !== id ||
      result.slug !== slug ||
      typeof result.content_after !== 'string' ||
      typeof result.diff !== 'string'
    )
      throw new APIError(502, 'INVALID_REVISION', 'Unexpected article revision')
    return result
  },
  versions: (id: string) =>
    apiClient.get<
      { commit_id: string; message: string; create_time: number }[]
    >('/v1/workspace-files/' + segment(id) + '/versions', config),
  skills: (id: string, signal?: AbortSignal, kwd?: string) =>
    apiClient
      .get<SkillTree>(skillPath(id), {
        ...config,
        signal,
        params: kwd ? { kwd } : undefined,
      })
      .then((tree) => {
        if (
          !validSkills(tree, id) ||
          (kwd && tree.tree.some((node) => node.kwd !== kwd))
        )
          throw new APIError(502, 'INVALID_SKILLS', 'Unexpected skill tree')
        return tree
      }),
  skill: (id: string, key: string, signal?: AbortSignal) =>
    apiClient
      .get<SkillPage>(skillPath(id, key), { ...config, signal })
      .then((page) => {
        if (
          page?.kb_id !== id ||
          page.kwd !== key ||
          !page.id ||
          typeof page.title !== 'string' ||
          typeof page.content_md !== 'string' ||
          !sourceIds(page.inlinks) ||
          !sourceIds(page.outlinks) ||
          !sourceIds(page.source_doc_ids)
        )
          throw new APIError(502, 'INVALID_SKILL', 'Unexpected skill page')
        return page
      }),
  deleteSkills: (id: string, key?: string) =>
    apiClient
      .delete<{ deleted: number }>(skillPath(id, key), config)
      .then((result) => {
        if (!Number.isSafeInteger(result?.deleted) || result.deleted < 0)
          throw new APIError(
            502,
            'INVALID_SKILL_DELETION',
            'Unconfirmed skill deletion',
          )
        return result
      }),
}
