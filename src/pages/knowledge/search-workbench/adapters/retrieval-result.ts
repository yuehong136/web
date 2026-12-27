import { readRetrievalScore } from '@/lib/knowledge/retrieval-score'
import type { LLMModel } from '@/types/api'

import type {
  RawLLMModel,
  RawLLMProviderPayload,
  RetrievalResult,
  RetrievalResultView,
} from '../types'

function firstPage(positions: RetrievalResult['positions']) {
  const page = positions?.[0]?.[0]
  return typeof page === 'number' && Number.isSafeInteger(page) && page > 0
    ? page
    : undefined
}

const getFileExtension = (fileName: string): string => {
  const lastDot = fileName.lastIndexOf('.')
  if (lastDot <= 0 || lastDot === fileName.length - 1) return 'txt'
  return fileName.slice(lastDot + 1).toLowerCase()
}

export const toRetrievalResultView = (
  raw: RetrievalResult,
): RetrievalResultView => {
  const name = raw.doc_name?.trim() || raw.docnm_kwd?.trim() || raw.doc_id
  return {
    id: raw.chunk_id,
    text: raw.text,
    highlight: raw.highlight,
    doc: {
      id: raw.doc_id,
      name,
      datasetId: raw.kb_id,
      page: firstPage(raw.positions),
      extension: getFileExtension(name),
    },
    // 缺失、null、NaN、非数字与超出 [0, 1] 的评分都记为 null（不可用），不再夹成 0 或 1
    scores: {
      combined: readRetrievalScore(raw.similarity),
      vector: readRetrievalScore(raw.vector_similarity),
      term: readRetrievalScore(raw.term_similarity),
    },
  }
}

/**
 * 保持后端返回的顺序：排序和分页都在检索服务端完成，前端只拿到当前页，
 * 不按评分重排，缺失或无效评分因此不会被当成 0 参与排序。
 */
export const toRetrievalResultViewList = (
  raws: RetrievalResult[],
): RetrievalResultView[] => raws.map(toRetrievalResultView)

export const isEnabledRawLLMModel = (model: RawLLMModel): boolean =>
  model.available !== false && model.status !== '0'

export const mapRerankModelsResponse = (
  response: Record<string, RawLLMProviderPayload | RawLLMModel[]>,
): LLMModel[] => {
  return Object.entries(response).flatMap(([providerName, providerValue]) => {
    const providerModels = Array.isArray(providerValue)
      ? providerValue
      : providerValue.llm || []

    return providerModels
      .filter((model) => {
        const modelType = model.mdl_type || model.type
        return modelType === 'rerank'
      })
      .map((model) => {
        const modelName = model.name || model.llm_name || ''
        return {
          id: model.id || `${modelName}@${providerName}`,
          llm_name: modelName,
          name: model.name,
          display_name: model.llm_name,
          fid: providerName,
          mdl_type: 'rerank',
          available: isEnabledRawLLMModel(model),
          status: model.status,
          max_tokens: model.max_tokens,
        } satisfies LLMModel
      })
  })
}
