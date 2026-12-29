import { ingestDatasetDocuments } from './knowledge-document-ingest'
import { changeDatasetDocumentStatus } from './knowledge-document-status'
import type { Document, DocumentFilter } from '@/types/api'
import { APIError, apiClient } from './client'
import { downloadDocumentFile } from './document-files'
import {
  parseDatasetDocuments,
  stopDatasetDocuments,
} from './knowledge-document-parsing'
import { knowledgeRestConfig as sdkBase } from './knowledge-config'
import {
  createEmptyDatasetDocument,
  createWebDatasetDocument,
  deleteDatasetDocuments,
  getDatasetDocumentFilter,
  listDatasetDocuments,
  uploadDatasetDocument,
} from './knowledge-rest'

interface ChunkDTO {
  id: string
  content: string
  document_id: string
  docnm_kwd?: string
  important_keywords?: string[]
  questions?: string[]
  tag_feas?: Record<string, number>
  tag_kwd?: string[]
  image_id?: string
  available: boolean
  positions?: number[][]
  doc_type_kwd?: string
}

interface ChunkListDTO {
  total: number
  chunks: ChunkDTO[]
  doc: Omit<
    ChunkList['doc'],
    'kb_id' | 'parser_id' | 'token_num' | 'chunk_num'
  > & {
    dataset_id: string
    chunk_method: string
    token_count: number
    chunk_count: number
  }
}

interface EditorChunk {
  chunk_id: string
  content_with_weight: string
  doc_id: string
  docnm_kwd: string
  important_kwd: string[]
  question_kwd: string[]
  tag_feas?: Record<string, number>
  tag_kwd?: string[]
  img_id: string
  available_int: number
  positions: number[][]
  doc_type_kwd?: string
}

interface ChunkList {
  total: number
  chunks: EditorChunk[]
  doc: {
    id: string
    thumbnail: string
    kb_id: string
    parser_id: string
    parser_config: unknown
    source_type: string
    type: string
    created_by: string
    name: string
    location: string
    size: number
    auth: unknown
    token_num: number
    chunk_num: number
    progress: number
    progress_msg: string
    process_begin_at: string
    process_duration: number
    meta_fields: unknown
    suffix: string
    run: string
    status: string
    create_date: string
    update_date: string
    create_time: number
    update_time: number
  }
}

const normalizeChunk = (chunk: ChunkDTO): EditorChunk => {
  if (
    typeof chunk.id !== 'string' ||
    !chunk.id ||
    typeof chunk.document_id !== 'string' ||
    !chunk.document_id ||
    typeof chunk.content !== 'string' ||
    typeof chunk.available !== 'boolean'
  )
    throw new APIError(200, 'INVALID_CHUNK', 'Invalid document chunk')
  return {
    chunk_id: chunk.id,
    content_with_weight: chunk.content,
    doc_id: chunk.document_id,
    docnm_kwd: chunk.docnm_kwd ?? '',
    important_kwd: chunk.important_keywords ?? [],
    question_kwd: chunk.questions ?? [],
    tag_kwd: chunk.tag_kwd,
    tag_feas: chunk.tag_feas,
    img_id: chunk.image_id ?? '',
    available_int: Number(chunk.available),
    positions: chunk.positions ?? [],
    doc_type_kwd: chunk.doc_type_kwd,
  }
}

const normalizeChunkList = (response: ChunkListDTO): ChunkList => {
  const doc = response.doc
  if (typeof doc.chunk_method !== 'string' || !doc.dataset_id)
    throw new APIError(200, 'INVALID_CHUNK_DOCUMENT', 'Invalid chunk document')
  return {
    total: response.total,
    chunks: response.chunks.map(normalizeChunk),
    doc: {
      ...doc,
      kb_id: doc.dataset_id,
      parser_id: doc.chunk_method,
      token_num: doc.token_count,
      chunk_num: doc.chunk_count,
    },
  }
}

export const knowledgeDocumentAPI = {
  list: (params: {
    kb_id: string
    keywords?: string
    page?: number
    page_size?: number
    orderby?: string
    desc?: boolean
    filter_params: DocumentFilter
  }): Promise<{ total: number; docs: Document[] }> =>
    listDatasetDocuments(params),

  /** The documents with these IDs, at most 100 at a time. */
  listByIds: async (kb_id: string, ids: readonly string[]) => {
    const { docs } = await listDatasetDocuments({
      kb_id,
      ids,
      page_size: ids.length,
      filter_params: {},
    })
    // Keep the returned selection scoped to the requested IDs.
    const wanted = new Set(ids)
    return docs.filter(({ id }) => wanted.has(id))
  },

  getFilter: getDatasetDocumentFilter,
  uploadFile: uploadDatasetDocument,
  createWeb: createWebDatasetDocument,
  createEmpty: createEmptyDatasetDocument,

  delete: (docIds: string[], datasetId: string): Promise<void> =>
    deleteDatasetDocuments(datasetId, docIds),
  ingest: ingestDatasetDocuments,
  parse: parseDatasetDocuments,
  stop: stopDatasetDocuments,
  download: downloadDocumentFile,
  changeStatus: changeDatasetDocumentStatus,
  rename: (docId: string, name: string): Promise<Document> =>
    apiClient.post('/v1/document/rename', { doc_id: docId, name }),

  listChunks: (params: {
    kb_id: string
    doc_id: string
    page?: number
    size?: number
    keywords?: string
    id?: string
    /** Only these chunks of the document; ids of other documents are ignored. */
    chunk_ids?: readonly string[]
    available_int?: number
  }): Promise<ChunkList> =>
    apiClient
      .get<ChunkListDTO>(
        `/datasets/${params.kb_id}/documents/${params.doc_id}/chunks`,
        {
          ...sdkBase,
          params: {
            page: params.page,
            page_size: params.size,
            keywords: params.keywords,
            ...(params.id ? { id: params.id } : {}),
            ...(params.chunk_ids?.length
              ? { chunk_ids: params.chunk_ids.join(',') }
              : {}),
            available:
              params.available_int === undefined
                ? undefined
                : Boolean(params.available_int),
          },
        },
      )
      .then(normalizeChunkList),

  createChunk: async (params: {
    kb_id: string
    doc_id: string
    content_with_weight: string
    important_kwd?: string[]
    question_kwd?: string[]
    tag_feas?: Record<string, number>
    tag_kwd?: string[]
    available_int?: number
    /** 图片 Base64 编码（纯 Base64，不含 Data URL 前缀）。 */
    image_base64?: string
  }): Promise<string> => {
    const result = await apiClient.post<{
      chunk?: { id?: unknown; dataset_id?: string; document_id?: string }
    }>(
      `/datasets/${params.kb_id}/documents/${params.doc_id}/chunks`,
      {
        content: params.content_with_weight,
        important_keywords: params.important_kwd ?? [],
        questions: params.question_kwd ?? [],
        tag_feas: params.tag_feas,
        tag_kwd: params.tag_kwd,
        image_base64: params.image_base64,
      },
      sdkBase,
    )
    const chunk = result?.chunk
    if (
      typeof chunk?.id !== 'string' ||
      !chunk.id.trim() ||
      chunk.dataset_id !== params.kb_id ||
      chunk.document_id !== params.doc_id
    )
      throw new APIError(200, 'CHUNK_UNCONFIRMED', 'Unconfirmed chunk creation')
    return chunk.id
  },
  setChunk: (params: {
    kb_id: string
    doc_id: string
    chunk_id: string
    content_with_weight: string
    important_kwd?: string[]
    question_kwd?: string[]
    tag_feas?: Record<string, number>
    tag_kwd?: string[]
    /** 图片 Base64 编码（纯 Base64，不含 Data URL 前缀）。 */
    image_base64?: string
    image_update_mode?: 'append' | 'replace'
  }): Promise<boolean> =>
    apiClient
      .patch(
        `/datasets/${params.kb_id}/documents/${params.doc_id}/chunks/${params.chunk_id}`,
        {
          content: params.content_with_weight,
          important_keywords: params.important_kwd ?? [],
          questions: params.question_kwd ?? [],
          tag_feas: params.tag_feas,
          tag_kwd: params.tag_kwd,
          image_base64: params.image_base64,
          image_update_mode: params.image_update_mode,
        },
        sdkBase,
      )
      .then(() => true),

  switchChunks: (params: {
    kb_id: string
    doc_id: string
    chunk_ids: string[]
    available_int: number
  }): Promise<boolean> =>
    apiClient
      .patch(
        `/datasets/${params.kb_id}/documents/${params.doc_id}/chunks`,
        {
          chunk_ids: params.chunk_ids,
          available: Boolean(params.available_int),
        },
        sdkBase,
      )
      .then((result) => {
        if (result !== true)
          throw new APIError(
            502,
            'INVALID_CHUNK_STATUS',
            'Missing status confirmation',
          )
        return true
      }),

  deleteChunks: (params: {
    kb_id: string
    doc_id: string
    chunk_ids: string[]
  }): Promise<boolean> =>
    apiClient
      .delete(`/datasets/${params.kb_id}/documents/${params.doc_id}/chunks`, {
        ...sdkBase,
        data: { chunk_ids: params.chunk_ids },
      })
      .then(() => true),
}
