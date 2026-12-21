import { z } from 'zod'
import {
  cameraRecipe,
  skillPackage,
  type SkillPackage,
} from '@/api/creative-recipes'
import { pack } from './skill-model'
import { EditError } from './timeline'

const limit = 8 * 1024 * 1024
const sheet = z.object({
  schema_version: z.literal('studio-exchange/1'),
  fps: z.literal(24),
  clips: z
    .array(
      z.object({
        camera: z
          .object({
            title: z.string(),
            version: z.string().regex(/^[a-f0-9]{64}$/),
            keys: cameraRecipe.shape.points,
          })
          .nullable(),
      }),
    )
    .min(1)
    .max(2048),
})
export type Choice = { seed: SkillPackage; clip?: number }
export async function readSkill(file: File | string): Promise<Choice[]> {
  if (
    typeof file === 'string'
      ? new TextEncoder().encode(file).length > limit
      : file.size > limit
  )
    throw new EditError('skill_file_large')
  try {
    const text = typeof file === 'string' ? file : await file.text()
    const json: unknown = JSON.parse(text)
    const direct = skillPackage.safeParse(json)
    if (direct.success) return [{ seed: direct.data }]
    // Project identifiers, camera samples and file locations never enter a skill.
    const source = sheet.parse(json)
    const cameras = new Map<string, Choice>()
    for (const [index, { camera }] of source.clips.entries()) {
      if (!camera) continue
      const payload = JSON.stringify(camera.keys, ['at', 'x', 'y', 'zoom'])
      const bytes = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(payload),
      )
      const hash = Array.from(new Uint8Array(bytes), (b) =>
        b.toString(16).padStart(2, '0'),
      ).join('')
      if (camera.version !== hash) throw new EditError('skill_camera_mismatch')
      const seed = skillPackage.parse(
        pack(camera.title, { tool: 'camera/1', points: camera.keys }),
      )
      const id = JSON.stringify([seed.title, hash])
      if (!cameras.has(id)) cameras.set(id, { seed, clip: index + 1 })
    }
    if (!cameras.size) throw new EditError('skill_no_camera')
    return Array.from(cameras.values())
  } catch (error) {
    throw error instanceof EditError
      ? error
      : new EditError('skill_file_invalid')
  }
}
