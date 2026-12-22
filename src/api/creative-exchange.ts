import { z } from 'zod'
import { apiClient, APIError } from '@/api/client'
import { studioBlob, studioValue, editHeaders } from '@/api/creative'
import { studioId as id, cutSchema } from '@/api/creative-document'
import { teamRoot, deltaSchema, type Scope } from '@/api/creative-team'

const frame = z.number().int().min(0).max(43200)
const returned = z.strictObject({
  schema_version: z.literal('studio-return/1'),
  fps: z.literal(24),
  package_id: id,
  revision_id: id,
  exchange_sha256: z.string().regex(/^[a-f0-9]{64}$/),
  clips: z
    .array(
      z.strictObject({
        id,
        start: frame,
        frames: frame.positive(),
        in_frame: frame,
      }),
    )
    .min(1)
    .max(2048),
})
const proposal = z.object({
  revision_id: id,
  document: cutSchema,
  delta: deltaSchema,
  frames: frame,
  previous_frames: frame,
  fixed_audio: z.number().int().min(0).max(512),
  shifted_lines: z.number().int().min(0).max(10000),
})
export type ReturnPlan = z.infer<typeof proposal>
export type Scenes = {
  jobs: string[]
  title: { name: string; caption: string } | null
}
export type EditorPackage = {
  revision_id: string
  exchange?: { cameras: Record<string, string> }
  scenes?: Scenes
}

const invalid = () => new APIError(422, 'INVALID_EDITOR_CUT', 'exchange_file')

export async function readReturn(file: File) {
  if (
    !file.name.toLowerCase().endsWith('.json') ||
    file.size < 1 ||
    file.size > 1048576
  )
    throw invalid()
  try {
    const result = returned.safeParse(JSON.parse(await file.text()))
    if (result.success) return result.data
  } catch {
    throw invalid()
  }
  throw invalid()
}

export const exchange = {
  adapter(scope: Scope) {
    return studioBlob(
      teamRoot(scope) + '/exchange/blender',
      ['application/octet-stream'],
      128 * 1024,
    )
  },
  async preview(scope: Scope, revision: string, file: File) {
    const body = await readReturn(file)
    const result = studioValue(
      proposal,
      await apiClient.post<unknown>(
        teamRoot(scope) + '/exchange',
        body,
        editHeaders(revision),
      ),
    )
    if (result.revision_id !== revision || body.revision_id !== revision)
      throw invalid()
    return result
  },
}
