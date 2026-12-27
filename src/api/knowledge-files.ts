import { z } from 'zod'
import { APIError, apiClient, type ApiEnvelope } from './client'
import { knowledgeRestConfig } from './knowledge-config'

const file = z.object({
  id: z.string().min(1),
  parent_id: z.string().min(1),
  name: z.string(),
  type: z.string(),
  source_type: z.string().nullish(),
  kbs_info: z.array(z.object({ kb_id: z.string() })),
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
  async link(ids: string[], dataset: string) {
    if (!ids.length || !dataset)
      throw new APIError(400, 'INVALID_SELECTION', 'Missing files or dataset')
    // Explicit add also protects existing links on servers whose default was replace.
    const receipt = await apiClient.post<ApiEnvelope<boolean>>(
      '/v1/files/link-to-datasets',
      {
        file_ids: [...new Set(ids)],
        kb_ids: [dataset],
      },
      { ...knowledgeRestConfig, params: { mode: 'add' }, withEnvelope: true },
    )
    if (receipt?.retcode !== 0 || receipt.data !== true)
      throw new APIError(200, 'LINK_UNCONFIRMED', 'Unconfirmed file request')
  },
}
