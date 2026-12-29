import { datasetSelectionId } from '@/lib/knowledge/dataset-id'
import * as z from 'zod/mini'
import { directParserConfig } from '../lib/knowledge/raptor-config'
import { isBuiltinParser, parserFormId } from '../types/document-parser'
import { APIError, apiClient, type ApiEnvelope } from './client'
import { knowledgeRestConfig as sdkBase } from './knowledge-config'
import { collectListWindow, isLargeListWindow } from './list-pagination'
import { modelIdSchema } from './llm-provider-types'
import { knowledgeDocumentAPI } from './knowledge-documents'
import { knowledgeMetadataAPI } from './knowledge-metadata'
import { knowledgeIndexAPI } from './knowledge-index'
import { knowledgeGraphAPI, knowledgeRetrievalAPI } from './knowledge-retrieval'
import { knowledgeTagAPI } from './knowledge-tags'
import { knowledgeIngestionAPI } from './knowledge-ingestions'
export type { IngestionSummary } from './knowledge-ingestions'
import type {
  KnowledgeBase,
  DatasetDTO,
  CreateKBRequest,
  UpdateKBRequest,
} from '../types/api'

/**
 * 防腐层：RESTful dataset 传输 DTO → 前端稳定领域模型 KnowledgeBase。
 * 仅吸收后端 `remap_dictionary_keys` 的 4 个字段名差异，其余字段透传。
 */
export const normalizeDataset = (dto: DatasetDTO): KnowledgeBase => {
  const fields: DatasetDTO & { ext?: unknown } = { ...dto }
  delete fields.ext
  if (dto.parser_config)
    fields.parser_config = directParserConfig(dto.parser_config)
  return {
    ...fields,
    metadata_settings: Array.isArray(dto.parser_config?.metadata)
      ? dto.parser_config.metadata
      : [],
    doc_num: dto.document_count ?? 0,
    chunk_num: dto.chunk_count ?? 0,
    parser_id: dto.parser_id ?? dto.chunk_method ?? 'naive',
    // A list may return model@instance@provider alongside the registered ID.
    embd_id:
      modelIdSchema.safeParse(dto.tenant_embd_id).data ??
      dto.embedding_model ??
      '',
    // Projections can omit model fields. Only an explicitly unbound dataset is text-only.
    ...(dto.embedding_model !== undefined &&
    !dto.embedding_model?.trim() &&
    !dto.tenant_embd_id
      ? { text_only: true }
      : {}),
  } as unknown as KnowledgeBase
}

/** toDatasetBody 的入参：CreateKBRequest 与 UpdateKBRequest 的并集（取较宽松的可空类型）。 */
type DatasetBodyInput = {
  name?: string
  description?: string | null
  avatar?: string | null
  permission?: string | null
  parser_id?: string | null
  pipeline_id?: string
  embd_id?: string | null
  parser_config?: Record<string, unknown> | null
  language?: string | null
  pagerank?: number | null
  similarity_threshold?: number
  vector_similarity_weight?: number
}

// Choose one parser authority per request. Never retry a failed write with a legacy payload.
const toDatasetBody = (
  data: DatasetBodyInput,
  backend: 'go' | 'python',
  operation: 'create' | 'update',
): Record<string, unknown> => {
  const create = operation === 'create'
  const body: Record<string, unknown> = {}
  if (data.name !== undefined) body.name = data.name
  if (create && backend === 'go' && (data.description || data.avatar)) {
    throw new APIError(
      400,
      'INVALID_CREATE_FIELDS',
      'Edit the description and avatar in knowledge base settings',
    )
  }
  if (!create || backend === 'python') {
    if (data.description != null) body.description = data.description
    if (data.avatar != null) body.avatar = data.avatar
  }
  if (data.permission != null) body.permission = data.permission
  if (data.pipeline_id) {
    if (backend === 'go' || create) body.parse_type = 2
    body.pipeline_id = data.pipeline_id
  } else if (backend === 'go') {
    if (data.parser_id) {
      body.parse_type = 1
      body.parser_id = data.parser_id
    } else if (data.pipeline_id === '' || data.parser_id === '') {
      throw new APIError(400, 'INVALID_PARSER', 'Choose a parser or pipeline')
    }
  } else {
    if (data.parser_id != null) body.chunk_method = data.parser_id
    if (!create && data.pipeline_id === '') body.pipeline_id = ''
  }
  if (data.embd_id != null) body.embedding_model = data.embd_id
  if (data.parser_config != null)
    body.parser_config = directParserConfig(data.parser_config)
  if (data.language !== undefined) body.language = data.language
  if (!create) {
    if (data.pagerank != null) body.pagerank = data.pagerank
    if (data.similarity_threshold !== undefined)
      body.similarity_threshold = data.similarity_threshold
    if (data.vector_similarity_weight !== undefined)
      body.vector_similarity_weight = data.vector_similarity_weight
  }
  return body
}

// Keep only the selection contract, not the full pipeline DSL.
const builtinCatalog = z.object({
  total: z.int().check(z.nonnegative()),
  canvas: z.array(
    z.object({
      id: z.string().check(z.minLength(1)),
      title: z.string(),
      enabled: z.boolean(),
    }),
  ),
})

async function builtinParsers(signal?: AbortSignal) {
  const result = builtinCatalog.safeParse(
    await apiClient.get<unknown>('/v1/pipelines', {
      ...sdkBase,
      params: { type: 'builtin' },
      signal,
    }),
  )
  if (!result.success || result.data.total !== result.data.canvas.length)
    throw new APIError(
      502,
      'INVALID_PARSER_RESPONSE',
      'Invalid built-in template list',
    )
  const methods = new Map<
    string,
    { parser_id: string; title: string; enabled: boolean }
  >()
  for (const { id, title, enabled } of result.data.canvas) {
    const parser_id = parserFormId(id)
    if (!isBuiltinParser(parser_id)) continue
    // An alias must not re-enable a disabled template.
    if (methods.get(parser_id)?.enabled !== false)
      methods.set(parser_id, { parser_id, title, enabled })
  }
  return [...methods.values()]
}

async function builtinPipeline(id: string, signal?: AbortSignal) {
  if (!isBuiltinParser(id))
    throw new APIError(400, 'INVALID_PARSER', 'Unknown built-in template')
  const result = z
    .object({
      dsl: z.looseObject({ components: z.record(z.string(), z.unknown()) }),
    })
    .safeParse(
      await apiClient.get<unknown>('/v1/pipelines/' + encodeURIComponent(id), {
        ...sdkBase,
        signal,
      }),
    )
  if (!result.success)
    throw new APIError(
      502,
      'INVALID_PARSER_RESPONSE',
      'Invalid built-in template',
    )
  return result.data.dsl
}

const datasetOwners = z.object({
  total: z.int().check(z.nonnegative()),
  filter: z.object({
    owner: z.array(
      z.object({
        id: z.string().check(z.minLength(1)),
        label: z.string(),
        count: z.int().check(z.positive()),
      }),
    ),
  }),
})

async function owners(signal?: AbortSignal) {
  const result = datasetOwners.safeParse(
    await apiClient.get<unknown>('/v1/datasets', {
      ...sdkBase,
      params: { type: 'filter' },
      signal,
    }),
  )
  const rows = result.data?.filter.owner
  if (
    !rows ||
    new Set(rows.map((row) => row.id)).size !== rows.length ||
    rows.reduce((count, row) => count + row.count, 0) !== result.data?.total
  ) {
    throw new APIError(
      502,
      'INVALID_OWNER_RESPONSE',
      'Invalid dataset owner list',
    )
  }
  return rows
}

export type DatasetListOrder = 'create_time' | 'update_time'

const idBatchSize = 100

async function byIds(
  ids: readonly string[],
  signal?: AbortSignal,
): Promise<KnowledgeBase[]> {
  const unique = [...new Set(ids.map(datasetSelectionId))]
  if (!unique.length) return []
  if (unique.some((id) => !id || id.includes(',')))
    throw new APIError(400, 'INVALID_DATASET_IDS', 'Invalid dataset selection')
  const current = apiClient.captureOwner()
  const assertActive = () => {
    if (signal?.aborted || !current())
      throw new DOMException('Aborted', 'AbortError')
  }
  const found = new Map<string, KnowledgeBase>()
  for (let i = 0; i < unique.length; i += idBatchSize) {
    assertActive()
    const batch = unique.slice(i, i + idBatchSize)
    const { kbs, total } = await knowledgeAPI.knowledgeBase.list({
      page: 1,
      page_size: batch.length,
      ids: batch,
      signal,
    })
    assertActive()
    const expected = new Set(batch)
    if (
      total !== batch.length ||
      kbs.length !== batch.length ||
      kbs.some((kb) => !expected.delete(kb.id))
    )
      throw new APIError(
        502,
        'INVALID_DATASET_SELECTION',
        'Unexpected dataset selection',
      )
    for (const kb of kbs) found.set(kb.id, kb)
  }
  return unique.map((id) => found.get(id)!)
}

export const knowledgeAPI = {
  // 知识库管理
  knowledgeBase: {
    owners,
    byIds,
    builtinParsers,
    builtinPipeline,
    backendLanguage: async (): Promise<'go' | 'python'> => {
      const data = await apiClient.get<{ language?: unknown } | null>(
        '/v1/language',
        { ...sdkBase, skipAuth: true, timeout: 3000 },
      )
      return data?.language === 'go' ? 'go' : 'python'
    },
    // 获取知识库列表 —— RESTful GET /api/v1/datasets
    // 总数在信封顶层 total_datasets，经 withEnvelope 取回；DTO 经 normalizeDataset 还原为 KnowledgeBase。
    list: async (params?: {
      page?: number
      page_size?: number
      orderby?: DatasetListOrder
      desc?: boolean
      keywords?: string
      ids?: readonly string[]
      signal?: AbortSignal
      owner_ids?: string[]
      parser_id?: string
      include_parsing_status?: boolean
    }): Promise<{ kbs: KnowledgeBase[]; total: number }> => {
      if (isLargeListWindow(params))
        return collectListWindow(
          params!,
          (page) => knowledgeAPI.knowledgeBase.list({ ...params, ...page }),
          'kbs',
          params?.signal,
        )
      const query = new URLSearchParams()
      if (params?.ids !== undefined) {
        if (
          !params.ids.length ||
          params.ids.some((id) => !id.trim() || id.includes(','))
        )
          throw new APIError(
            400,
            'INVALID_DATASET_IDS',
            'Invalid dataset selection',
          )
        for (const id of params.ids) query.append('ids', id)
      }
      query.set('page', String(params?.page ?? 1))
      query.set('page_size', String(params?.page_size ?? 12))
      query.set('orderby', params?.orderby ?? 'update_time')
      query.set('desc', String(params?.desc ?? true))
      if (params?.keywords) query.set('keywords', params.keywords)
      if (params?.parser_id) query.set('parser_id', params.parser_id)
      if (params?.include_parsing_status)
        query.set('include_parsing_status', 'true')
      // owner_ids 为可重复 query 参数：?owner_ids=a&owner_ids=b
      for (const id of params?.owner_ids ?? []) query.append('owner_ids', id)

      const env = await apiClient.get<ApiEnvelope<DatasetDTO[]>>(
        `/v1/datasets?${query.toString()}`,
        {
          ...sdkBase,
          withEnvelope: 'total_datasets',
          responseContract: 'rest200',
          signal: params?.signal,
        },
      )
      if (
        !Array.isArray(env.data) ||
        typeof env.total !== 'number' ||
        !Number.isSafeInteger(env.total) ||
        env.total < env.data.length ||
        env.data.some(
          (row) =>
            !row ||
            typeof row.id !== 'string' ||
            !row.id ||
            typeof row.name !== 'string',
        )
      ) {
        throw new APIError(
          502,
          'INVALID_DATASET_LIST',
          'Invalid dataset list response',
        )
      }
      return { kbs: env.data.map(normalizeDataset), total: env.total }
    },

    // 获取知识库详情
    get: async (kbId: string): Promise<KnowledgeBase> =>
      normalizeDataset(
        await apiClient.get<DatasetDTO>(
          `/v1/datasets/${encodeURIComponent(kbId)}`,
          sdkBase,
        ),
      ),

    // 创建知识库 —— RESTful POST /api/v1/datasets，服务端可自动分配不重名的名称
    create: async (
      data: CreateKBRequest,
      backend: 'go' | 'python' = 'python',
    ): Promise<{ kb_id: string; name: string }> => {
      const ds = await apiClient.post<DatasetDTO>(
        '/v1/datasets',
        toDatasetBody(data, backend, 'create'),
        sdkBase,
      )
      return { kb_id: ds.id, name: ds.name }
    },

    // 更新知识库 —— RESTful PUT /api/v1/datasets/{dataset_id}
    update: async (
      data: UpdateKBRequest,
      backend: 'go' | 'python' = 'python',
    ): Promise<KnowledgeBase> => {
      const ds = await apiClient.put<DatasetDTO>(
        `/v1/datasets/${data.kb_id}`,
        toDatasetBody(data, backend, 'update'),
        sdkBase,
      )
      return normalizeDataset(ds)
    },

    // 删除知识库 —— RESTful DELETE /api/v1/datasets，body { ids:[...] }
    delete: (kbId: string): Promise<void> =>
      apiClient.delete('/v1/datasets', { ...sdkBase, data: { ids: [kbId] } }),

    // 数据集聚合图；文档子图可经 knowledgeGraphAPI.get 的 docId 参数读取。
    getKnowledgeGraph: knowledgeGraphAPI.get,
  },

  // 文档管理
  document: knowledgeDocumentAPI,

  tag: knowledgeTagAPI,
  retrievalTest: knowledgeRetrievalAPI,

  logs: knowledgeIngestionAPI,

  // Metadata 管理
  metadata: knowledgeMetadataAPI,

  generate: knowledgeIndexAPI,
}
