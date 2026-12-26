import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { knowledgeAPI } from '@/api/knowledge'
import { documentKeys } from '@/hooks/use-document-request'
import { knowledgeKeys } from '@/hooks/use-knowledge-request'
import { metadataValueType } from '@/lib/metadata-config'
import { toast } from '@/lib/toast'
import type {
  MetadataBatchRequest,
  KBMetadataSettingsRequest,
  DocumentMetadataSettingsRequest,
  MetadataTableData,
} from '@/types/api'

// metadata 域 query key 工厂（形状复刻原中央 queryKeys.metadata，逐元素不变）
export const metadataKeys = {
  all: ['metadata'] as const,
  summary: (kbId: string, docIds?: string[]) =>
    [...metadataKeys.all, 'summary', kbId, docIds?.join(',') ?? 'all'] as const,
  fields: (kbId: string) => [...metadataKeys.all, 'fields', kbId] as const,
}

export function useMetadataFieldKeys(kbId: string | undefined) {
  return useQuery({
    queryKey: metadataKeys.fields(kbId ?? ''),
    queryFn: () => knowledgeAPI.metadata.getKeys([kbId!]),
    enabled: Boolean(kbId),
  })
}

// ============================================================================
// 工具函数 - Metadata 数据格式转换
// ============================================================================

/**
 * 将 API 返回的 summary 数据转换为表格数据格式
 */
type MetadataSummaryFieldValues =
  | Array<[string | number, number]>
  | {
      type?: string
      values?: Array<[string | number, number]>
    }
  | Record<string, number>
  | null
  | undefined

function normalizeSummaryValues(values: MetadataSummaryFieldValues): string[] {
  if (Array.isArray(values)) {
    return values.map(([value]) => String(value))
  }

  if (values && typeof values === 'object') {
    if ('values' in values && Array.isArray(values.values)) {
      return values.values.map(([value]) => String(value))
    }

    return Object.keys(values)
  }

  return []
}

export function summaryToTableData(
  summary: Record<string, MetadataSummaryFieldValues>,
): MetadataTableData[] {
  return Object.entries(summary).map(([field, summaryField]) => {
    const values = normalizeSummaryValues(summaryField)
    return {
      field,
      description: '',
      valueType: metadataValueType(
        summaryField && 'type' in summaryField ? summaryField.type : undefined,
      ),
      values,
      originalValues: values,
    }
  })
}

/**
 * 将表格数据转换为 JSON 格式 (用于文档 meta_fields)
 */
export function tableDataToJSON(
  data: MetadataTableData[],
): Record<string, string[]> {
  return data.reduce<Record<string, string[]>>((acc, item) => {
    acc[item.field] = item.values
    return acc
  }, {})
}

export { tableDataToSettings, settingsToTableData } from '@/lib/metadata-config'

/**
 * 将 JSON 格式的 meta_fields 转换为表格数据
 */
export function jsonToTableData(
  data: Record<string, string | string[]>,
): MetadataTableData[] {
  return Object.entries(data).map(([field, value]) => {
    let values: string[] = []
    if (Array.isArray(value)) {
      values = value
    } else if (typeof value === 'string') {
      values = [value]
    } else if (value !== null && value !== undefined) {
      values = [String(value)]
    }
    return {
      field,
      description: '',
      values,
    }
  })
}

// ============================================================================
// React Query Hooks
// ============================================================================

/**
 * 获取知识库 Metadata 汇总
 */
export const useMetadataSummary = (
  kbId: string,
  enabled: boolean = true,
  docIds?: string[],
) => {
  return useQuery({
    queryKey: metadataKeys.summary(kbId, docIds),
    queryFn: () =>
      kbId ? knowledgeAPI.metadata.getSummary(kbId, docIds) : { summary: {} },
    enabled: !!kbId && enabled,
  })
}

/**
 * 批量更新/删除 Metadata
 */
export const useBatchUpdateMetadata = () => {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: MetadataBatchRequest) =>
      knowledgeAPI.metadata.batchUpdate(data),
    onSuccess: (result) => {
      // 使 metadata summary 缓存失效
      queryClient.invalidateQueries({ queryKey: metadataKeys.all })
      // 使文档列表缓存失效
      queryClient.invalidateQueries({ queryKey: documentKeys.all })

      toast.success(
        result.updated > 0
          ? t('knowledge.metadata.editor.updated', { count: result.updated })
          : t('common.saved'),
      )
    },
    onError: () => {
      toast.error(t('knowledge.chunks.errors.saveMeta'))
    },
  })
}

/**
 * 更新知识库 Metadata 模板设置
 */
export const useUpdateKBMetadataSettings = () => {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: KBMetadataSettingsRequest) =>
      knowledgeAPI.metadata.updateKBSettings(data),
    onSuccess: (_, variables) => {
      // 使知识库详情缓存失效（活的 KB 详情查询在 knowledgeKeys 根下）
      queryClient.invalidateQueries({
        queryKey: knowledgeKeys.detail(variables.kb_id),
      })
      toast.success(t('common.saved'))
    },
    onError: () => {
      toast.error(t('knowledge.chunks.errors.saveMeta'))
    },
  })
}

/**
 * 更新单文档 Metadata 模板设置
 */
export const useUpdateDocumentMetadataSettings = () => {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: DocumentMetadataSettingsRequest) =>
      knowledgeAPI.metadata.updateDocumentSettings(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: documentKeys.all })
      toast.success(t('common.saved'))
    },
    onError: () => {
      toast.error(t('knowledge.chunks.errors.saveMeta'))
    },
  })
}
