import { apiClient } from './client'
import { knowledgeRestConfig } from './knowledge-config'

export type DatasetStructureJob =
  | 'structure_graph'
  | 'structure_mindmap'
  | 'session_graph'
  | 'session_essence'
  | 'timeline'
  | 'structure'
export type DatasetIndexType =
  DatasetStructureJob | 'graph' | 'raptor' | 'mindmap' | 'artifact' | 'skill'
export interface IndexTrace {
  id: string
  progress: number
  progress_msg: string
  begin_at: string
  create_date: string
  update_date: string
  /** Epoch milliseconds; the dates above come without a time zone. */
  create_time?: number
  update_time?: number
  process_duration: number
  task_type: string
}
const indexPath = (datasetId: string, type: DatasetIndexType) =>
  `/v1/datasets/${encodeURIComponent(datasetId)}/index?type=${type}`

export const knowledgeIndexAPI = {
  run: (
    datasetId: string,
    type: DatasetIndexType,
  ): Promise<{ task_id: string }> =>
    apiClient.post(indexPath(datasetId, type), undefined, knowledgeRestConfig),
  trace: (
    datasetId: string,
    type: DatasetIndexType,
  ): Promise<IndexTrace | Record<string, never>> =>
    apiClient.get(indexPath(datasetId, type), knowledgeRestConfig),
  delete: (
    datasetId: string,
    type: DatasetIndexType,
    options?: { wipe?: boolean; taskId?: string },
  ): Promise<Record<string, never>> =>
    apiClient.delete(
      indexPath(datasetId, type) +
        (options?.wipe === false ? '&wipe=false' : '') +
        (options?.taskId
          ? `&task_id=${encodeURIComponent(options.taskId)}`
          : ''),
      knowledgeRestConfig,
    ),
}
