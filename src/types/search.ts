import type { AppOwnerInfo } from '@/types/app-owner'
import type { ReferenceMetadataConfig } from '@/types/reference-metadata'
import type { ReferenceChunk } from '@/utils/reference-replacer'
export enum SearchExecutionPhase {
  IDLE = 'idle',
  RETRIEVING = 'retrieving',
  SUMMARIZING = 'summarizing',
  RELATED = 'related',
  COMPLETE = 'complete',
  ERROR = 'error',
  STOPPED = 'stopped',
}

export enum SearchExecutionMode {
  QUICK_QA = 'quick_qa',
  DEEP_RESEARCH = 'deep_research',
  TASK_EXECUTION = 'task_execution',
}

export enum SearchSourceMode {
  KNOWLEDGE_BASE = 'knowledge_base',
  WEB = 'web',
  HYBRID = 'hybrid',
}

export interface LLMSetting {
  temperature_enabled?: boolean
  top_p_enabled?: boolean
  presence_penalty_enabled?: boolean
  frequency_penalty_enabled?: boolean
  temperature?: number
  top_p?: number
  presence_penalty?: number
  frequency_penalty?: number
  max_tokens?: number
}

export interface SearchConfig {
  reference_metadata?: ReferenceMetadataConfig
  kb_ids: string[]
  similarity_threshold: number
  vector_similarity_weight: number
  top_k: number
  summary: boolean
  chat_id?: string
  llm_setting?: LLMSetting
  related_search: boolean
  use_rerank: boolean
  rerank_id?: string
  use_kg: boolean
  web_search?: boolean
  query_mindmap?: boolean
  cross_languages?: string[]
  meta_data_filter?: {
    method: 'disabled' | 'auto' | 'semi_auto' | 'manual'
    logic?: 'and' | 'or'
    semi_auto?: Array<string | { key: string; op?: string }>
    manual?: Array<{ key: string; op: string; value: string }>
  }
}

export interface SearchApp {
  created_by?: string
  id: string
  name: string
  description?: string
  avatar?: string | null
  search_config: SearchConfig
  tenant_id: string
  create_time: number
  update_time: number
}

export interface SearchAppListItem extends Partial<AppOwnerInfo> {
  id: string
  name: string
  description?: string
  avatar?: string | null
  kb_ids: string[]
  summary?: boolean
  related_search?: boolean
  create_time: number
  update_time: number
}

export interface ChunkResult {
  url?: string | null
  document_url?: string | null
  document_metadata?: Record<string, unknown>
  chunk_id: string
  text: string
  content_with_weight?: string
  doc_id: string
  docnm_kwd: string
  kb_id: string
  similarity: number
  vector_similarity: number
  term_similarity: number
  highlight?: string
  positions?: number[][]
  img_id?: string
  doc_type_kwd?: string
}

export interface DocAgg {
  url?: string | null
  doc_name: string
  doc_id: string
  count: number
}

export interface SearchTurn {
  id: string
  query: string
  executionMode: SearchExecutionMode
  sourceMode: SearchSourceMode
  summaryEnabled: boolean
  relatedEnabled: boolean
  mindmapEnabled: boolean
  rerankEnabled: boolean
  rerankModelId: string
  rerankModelName: string
  kbIdsSnapshot: string[]
  summary: string
  summaryReferences: ReferenceChunk[]
  thinking?: string
  isStreaming: boolean
  chunks: ChunkResult[]
  docAggs: DocAgg[]
  relatedQuestions: string[]
  total: number
  phase: SearchExecutionPhase
  latencyMs?: number
  errorMessage?: string
  errorMessageKey?: string
}
