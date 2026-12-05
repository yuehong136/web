import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { knowledgeAPI } from '@/api/knowledge'
import type { InspectorPanelProps } from '@/components/patterns'
import { LogTabType, knowledgeLogKeys } from '../constants'
import type { LogDetailModalState } from '../types'
import { LogDetailBody } from './log-detail-sections'
import { LogLoadError } from './log-load-error'
import { LogTableSkeleton } from './log-table-state'

/**
 * Inspector props for the selected log, replacing the detail dialog so the
 * log list stays visible. Both log tabs load their current record on open.
 */
export function useLogInspectorPanel(
  detail: LogDetailModalState,
): InspectorPanelProps {
  const { t } = useTranslation()
  const { id } = useParams<{ id: string }>()
  const { open, selectedLog, activeTab, closeDetail } = detail
  const isFileLogs = activeTab === LogTabType.FILE_LOGS
  const logId = selectedLog?.id
  const showDetail = open && !!id && !!logId
  const record = useQuery({
    queryKey: knowledgeLogKeys.detail(id, logId),
    queryFn: () => knowledgeAPI.logs.get(id!, logId!),
    enabled: showDetail,
    staleTime: 0,
    gcTime: 0,
  })

  let content
  if (record.isPending) content = <LogTableSkeleton rows={3} />
  else if (record.error)
    content = <LogLoadError onRetry={() => void record.refetch()} />
  else
    content = (
      <LogDetailBody logInfo={record.data ?? null} activeTab={activeTab} />
    )

  return {
    open: showDetail,
    onOpenChange: (next) => {
      if (!next) closeDetail()
    },
    scopeKey: 'knowledge-log',
    title: isFileLogs
      ? t('knowledge.logs.detail.fileTitle')
      : t('knowledge.logs.detail.datasetTitle'),
    content: showDetail ? content : null,
  }
}
