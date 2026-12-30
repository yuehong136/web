import { z } from 'zod'
import { APIError, apiClient, type ApiEnvelope } from './client'
import { knowledgeRestConfig } from './knowledge-config'

const file = z.object({
  id: z.string().min(1),
  parent_id: z.string().min(1),
  name: z.string(),
  type: z.string(),
  source_type: z.string().nullish(),
  kbs_info: z.array(
    z.object({ kb_id: z.string().min(1), document_id: z.string().min(1) }),
  ),
})
const ancestors = z.object({
  parent_folders: z.array(file.omit({ kbs_info: true })),
})
const listing = z.object({
  files: z.array(file),
  total: z.number().int().nonnegative(),
  parent_folder: z.object({ id: z.string().min(1) }),
})
export type LibraryFile = z.infer<typeof file>
export type FileLinks =
  | { mode: 'add'; fileIds: string[]; datasetIds: string[] }
  | { mode: 'replace'; fileId: string; datasetIds: string[]; remove: string[] }

const rest = { ...knowledgeRestConfig, responseContract: 'rest200' } as const
export const knowledgeFiles = {
  // Both services include the requested entry in its ancestry. Never fetch
  // file contents just to display a saved selection.
  async sourceName(id: string, signal?: AbortSignal) {
    if (!id || id === '.' || id === '..' || /[\\/]/.test(id)) return null
    const result = ancestors.safeParse(
      await apiClient.get<unknown>(
        '/v1/files/' + encodeURIComponent(id) + '/ancestors',
        {
          ...rest,
          signal,
        },
      ),
    )
    if (!result.success) return null
    const chain = result.data.parent_folders
    if (
      chain.some(
        (entry) =>
          entry.source_type ||
          (entry.type === 'folder' &&
            ['skills', '.knowledgebase'].includes(entry.name.toLowerCase())),
      )
    )
      return null
    return (
      chain.find(
        (entry) =>
          entry.id === id && entry.parent_id !== id && entry.type !== 'folder',
      )?.name ?? null
    )
  },
  async list(parent?: string, page = 1, signal?: AbortSignal) {
    const result = listing.safeParse(
      await apiClient.get<unknown>('/v1/files', {
        ...rest,
        params: {
          ...(parent && { parent_id: parent }),
          page,
          page_size: 20,
          orderby: 'id',
          desc: false,
        },
        signal,
      }),
    )
    if (!result.success)
      throw new APIError(200, 'INVALID_FILES', 'Invalid file list')
    const { files, total, parent_folder } = result.data
    const folder = parent ?? parent_folder.id
    const seen = new Set<string>()
    const entries = files.filter((item) => {
      if (item.parent_id !== folder || item.id === folder || seen.has(item.id))
        return false
      seen.add(item.id)
      return (
        item.source_type !== 'python_skill_space_core' &&
        !(item.type === 'folder' && item.name.toLowerCase() === 'skills')
      )
    })
    return { folder, total, entries }
  },
  async move(id: string, destination: string) {
    const result = await apiClient.post<unknown>(
      '/v1/files/move',
      { src_file_ids: [id], dest_file_id: destination },
      rest,
    )
    if (result !== true)
      throw new APIError(200, 'MOVE_UNCONFIRMED', 'Unconfirmed file move')
  },
  async link(request: FileLinks) {
    const fileIds =
      request.mode === 'add' ? [...new Set(request.fileIds)] : [request.fileId]
    const datasetIds = [...new Set(request.datasetIds)]
    const remove =
      request.mode === 'replace' ? [...new Set(request.remove)] : []
    if (
      !fileIds.length ||
      (!datasetIds.length && !remove.length) ||
      [...fileIds, ...datasetIds, ...remove].some(
        (id) => !id || id.trim() !== id || /[\\/]/.test(id),
      ) ||
      remove.some((id) => datasetIds.includes(id))
    )
      throw new APIError(
        400,
        'INVALID_SELECTION',
        'Invalid file or dataset selection',
      )

    // An omitted removal list means full replacement. This editor updates only
    // the links the user reviewed, including an explicit [] for add-only edits.
    const receipt = await apiClient.post<ApiEnvelope<boolean>>(
      '/v1/files/link-to-datasets',
      {
        file_ids: fileIds,
        kb_ids: datasetIds,
        ...(request.mode === 'replace' && { remove_kb_ids: remove }),
      },
      {
        ...knowledgeRestConfig,
        params: { mode: request.mode },
        withEnvelope: true,
      },
    )
    if (receipt?.retcode !== 0 || receipt.data !== true)
      throw new APIError(200, 'LINK_UNCONFIRMED', 'Unconfirmed file request')
  },
}
