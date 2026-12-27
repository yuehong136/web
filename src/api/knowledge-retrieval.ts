import type { ReferenceMetadataConfig } from '@/types/reference-metadata'
import { APIError, apiClient } from './client'
import { knowledgeRestConfig } from './knowledge-config'
import type { MetadataCondition } from '../types/api'

export interface DatasetGraphResponse {
  graph: {
    nodes?: Array<Record<string, unknown>>
    edges?: Array<Record<string, unknown>>
  }
  mind_map: Record<string, unknown>
}

export const knowledgeRetrievalAPI = {
  // 执行检索测试
  test: async (
    data: {
      reference_metadata?: ReferenceMetadataConfig
      kb_ids: string[]
      question: string
      page?: number
      size?: number
      doc_ids?: string[] | null
      similarity_threshold?: number
      vector_similarity_weight?: number
      use_kg?: boolean
      toc_enhance?: boolean
      top_k?: number
      rerank_id?: string | null
      tenant_rerank_id?: string | null
      search_id?: string | null
      highlight?: boolean
      keyword?: boolean
      search_mode?: {
        type: 'sparse' | 'dense' | 'hybrid' | 'fusion'
        weight_dense?: number
        weight_sparse?: number
        weights?: string
      } | null
      cross_languages?: string[] | null
      meta_data_filter?: {
        method: 'auto' | 'semi_auto' | 'manual'
        logic?: 'and' | 'or'
        semi_auto?: Array<string | { key: string; op?: string }>
        manual?: Array<{ key: string; op: string; value: string }>
      }
      metadata_condition?: MetadataCondition
    },
    options?: { signal?: AbortSignal },
  ): Promise<{
    total: number
    chunks: Array<{
      document_metadata?: Record<string, unknown>
      chunk_id: string
      text: string
      doc_id: string
      doc_name?: string | null
      docnm_kwd?: string | null
      kb_id: string
      // 存储未计算的评分分项为 null
      similarity: number | null
      vector_similarity: number | null
      term_similarity: number | null
      highlight?: string
      positions?: number[][]
    }>
    doc_aggs: Array<{
      doc_name: string
      doc_id: string
      count: number
    }>
    labels: Record<string, unknown> | null
  }> => {
    const { kb_ids, ...body } = data
    if (!kb_ids.length || kb_ids.some((id) => !id.trim()))
      throw new APIError(400, 'INVALID_DATASET_SELECTION', 'Select a dataset')
    return apiClient.post(
      '/v1/datasets/search',
      { ...body, dataset_ids: kb_ids },
      {
        ...knowledgeRestConfig,
        responseContract: 'rest200',
        signal: options?.signal,
      },
    )
  },
}

export const knowledgeGraphAPI = {
  get: (datasetId: string, docId?: string): Promise<DatasetGraphResponse> =>
    apiClient.get(`/v1/datasets/${encodeURIComponent(datasetId)}/graph`, {
      ...knowledgeRestConfig,
      responseContract: 'rest200',
      params: docId === undefined ? undefined : { doc_id: docId },
    }),
}
