import type { MetadataFieldDefinition } from './metadata'

export interface KnowledgeBase extends Pick<
  DatasetDTO,
  'embedding_model' | 'chunk_count'
> {
  id: string
  avatar?: string | null
  name: string
  language?: string
  description?: string | null
  tenant_id: string
  permission: string
  doc_num: number
  token_num: number
  chunk_num: number
  parser_id: string
  pipeline_id?: string | null
  embd_id: string
  text_only?: boolean
  nickname?: string
  tenant_avatar?: string | null
  update_time: number // 时间戳格式

  created_by?: string
  similarity_threshold?: number
  vector_similarity_weight?: number
  parser_config?: Record<string, any>
  pagerank?: number
  status?: string
  create_time?: string
  size?: number

  // Metadata 模板设置
  metadata_settings?: MetadataFieldDefinition[]
  enable_metadata?: boolean
}

/**
 * /api/v1/datasets 的 Python 响应使用 chunk_method，Go 响应使用 parser_id。
 * 两端均返回 document_count、chunk_count 和 embedding_model。
 * normalizeDataset 将这些字段映射为业务层使用的 {@link KnowledgeBase}。
 */
export interface DatasetDTO {
  id: string
  name: string
  avatar?: string | null
  description?: string | null
  tenant_id?: string
  permission?: string
  language?: string
  document_count?: number
  chunk_count?: number
  chunk_method?: string
  parser_id?: string
  embedding_model?: string | null
  tenant_embd_id?: string | number | null
  token_num?: number
  nickname?: string
  tenant_avatar?: string | null
  created_by?: string
  parser_config?: Record<string, any>
  pagerank?: number
  status?: string
  update_time?: number
  create_time?: string
  [key: string]: unknown
}
